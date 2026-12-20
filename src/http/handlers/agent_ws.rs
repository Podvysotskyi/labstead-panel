use std::sync::Arc;
use std::time::Duration;

use crate::protocol::{AgentMessage, ControlMessage, PROTOCOL_VERSION};
use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::http::HeaderMap;
use futures_util::{SinkExt, StreamExt};
use laravel::model::update;
use laravel::prelude::*;

use crate::events::{ServerMetricsUpdated, ServerStatusChanged};
use crate::models::{Server, ServerStatus};
use crate::services::agent_hub::{AgentHub, DEFAULT_HEARTBEAT_INTERVAL_SECS};

const MAX_AGENT_FRAME_BYTES: usize = 4 * 1024 * 1024;
const HELLO_TIMEOUT_SECS: u64 = 15;
const CLOSE_CODE_PROTOCOL_MISMATCH: u16 = 4002;

pub async fn connect(
    headers: HeaderMap,
    ws: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> laravel::Result<Response> {
    let token = extract_bearer_token(&headers).ok_or_else(|| laravel::abort(401))?;
    let candidate_hash = Server::hash_token(token);

    let Some(server) = Server::first_where(Server::token_hash.eq(&candidate_hash)).await? else {
        tracing::warn!("rejected agent websocket connection with unknown token");
        return Err(laravel::abort(401));
    };

    if !Server::verify_token_hash(&server.token_hash, token) {
        return Err(laravel::abort(401));
    }

    let Ok(ws) = ws else {
        return Err(laravel::abort(400));
    };

    let hub: Arc<AgentHub> = laravel::resolve::<AgentHub>().await?.into();
    Ok(ws
        .max_frame_size(MAX_AGENT_FRAME_BYTES)
        .max_message_size(MAX_AGENT_FRAME_BYTES)
        .on_upgrade(move |socket| handle_agent_socket(socket, server, hub))
        .into_response())
}

fn extract_bearer_token(headers: &HeaderMap) -> Option<&str> {
    let header = headers.get(axum::http::header::AUTHORIZATION)?;
    let value = header.to_str().ok()?;
    let token = value.strip_prefix("Bearer ")?.trim();
    if token.is_empty() { None } else { Some(token) }
}

async fn handle_agent_socket(socket: WebSocket, mut server: Server, hub: Arc<AgentHub>) {
    let server_id = server.id;
    let (mut ws_tx, mut ws_rx) = socket.split();

    let hello = tokio::time::timeout(Duration::from_secs(HELLO_TIMEOUT_SECS), async {
        while let Some(Ok(frame)) = ws_rx.next().await {
            match frame {
                Message::Text(text) => {
                    if let Ok(msg) = serde_json::from_str::<AgentMessage>(&text) {
                        return Some(msg);
                    }
                    return None;
                }
                Message::Ping(payload) => {
                    let _ = ws_tx.send(Message::Pong(payload)).await;
                }
                Message::Close(_) => return None,
                _ => {}
            }
        }
        None
    })
    .await;

    let (protocol_version, agent_version, host) = match hello {
        Ok(Some(AgentMessage::Hello {
            protocol_version,
            agent_version,
            host,
        })) => (protocol_version, agent_version, host),
        _ => {
            tracing::warn!(%server_id, "agent disconnected or timed out before Hello handshake");
            return;
        }
    };

    if protocol_version != PROTOCOL_VERSION {
        tracing::warn!(
            %server_id,
            agent_protocol = protocol_version,
            expected_protocol = PROTOCOL_VERSION,
            "agent protocol version mismatch"
        );
        let _ = ws_tx
            .send(Message::Close(Some(CloseFrame {
                code: CLOSE_CODE_PROTOCOL_MISMATCH,
                reason: "protocol version mismatch".into(),
            })))
            .await;
        return;
    }

    let (session_id, mut ctrl_rx, mut close_rx) = hub.register_session(server_id).await;
    let now = laravel::now();
    let now_str = now.to_string();

    if let Err(error) = update!(server {
        status: ServerStatus::Online,
        hostname: Some(host.hostname.clone()),
        agent_version: Some(agent_version.clone()),
        os_name: Some(host.os_name.clone()),
        kernel_version: Some(host.kernel_version.clone()),
        arch: Some(host.arch.clone()),
        cpu_cores: Some(host.cpu_cores as i32),
        total_memory_bytes: Some(host.total_memory_bytes as i64),
        docker_version: host.docker_version.clone(),
        last_seen_at: Some(now),
    })
    .await
    {
        tracing::error!(%server_id, %error, "failed to persist agent Hello metadata");
    }

    if let Err(error) = (ServerStatusChanged {
        server_id,
        status: ServerStatus::Online,
        hostname: Some(host.hostname.clone()),
        agent_version: Some(agent_version.clone()),
        os_name: Some(host.os_name.clone()),
        arch: Some(host.arch.clone()),
        cpu_cores: Some(host.cpu_cores as i32),
        total_memory_bytes: Some(host.total_memory_bytes as i64),
        docker_version: host.docker_version.clone(),
        last_seen_at: Some(now_str),
    })
    .dispatch()
    .await
    {
        tracing::warn!(%server_id, %error, "failed to broadcast ServerStatusChanged(online)");
    }

    let welcome = ControlMessage::Welcome {
        server_id: server_id.to_string(),
        heartbeat_interval_secs: DEFAULT_HEARTBEAT_INTERVAL_SECS,
    };
    if let Ok(json) = serde_json::to_string(&welcome)
        && ws_tx.send(Message::Text(json.into())).await.is_err()
    {
        cleanup_session(&hub, server_id, session_id).await;
        return;
    }

    tracing::info!(%server_id, server_name = %server.name, %agent_version, "server agent connected");

    loop {
        tokio::select! {
            _ = &mut close_rx => {
                let _ = ws_tx.send(Message::Close(None)).await;
                break;
            }
            maybe_ctrl = ctrl_rx.recv() => {
                let Some(ctrl_msg) = maybe_ctrl else {
                    break;
                };
                match serde_json::to_string(&ctrl_msg) {
                    Ok(text) => {
                        if ws_tx.send(Message::Text(text.into())).await.is_err() {
                            break;
                        }
                    }
                    Err(error) => {
                        tracing::error!(%server_id, %error, "failed to serialize ControlMessage");
                    }
                }
            }
            incoming = ws_rx.next() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        handle_agent_message(&hub, &mut server, &text).await;
                    }
                    Some(Ok(Message::Ping(payload))) => {
                        if ws_tx.send(Message::Pong(payload)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Pong(_))) => {}
                    Some(Ok(Message::Close(_))) | None => {
                        break;
                    }
                    Some(Ok(_)) => {}
                    Some(Err(error)) => {
                        tracing::debug!(%server_id, %error, "agent websocket read error");
                        break;
                    }
                }
            }
        }
    }

    cleanup_session(&hub, server_id, session_id).await;
    tracing::info!(%server_id, "server agent disconnected");
}

async fn handle_agent_message(hub: &AgentHub, server: &mut Server, raw: &str) {
    let message: AgentMessage = match serde_json::from_str(raw) {
        Ok(msg) => msg,
        Err(error) => {
            tracing::warn!(server_id = %server.id, %error, "invalid AgentMessage JSON");
            return;
        }
    };

    match message {
        AgentMessage::Heartbeat { metrics } => {
            let now = laravel::now();
            let now_str = now.to_string();
            let metrics_json = serde_json::to_value(&metrics).ok();

            if let Err(error) = update!(*server {
                status: ServerStatus::Online,
                last_seen_at: Some(now),
                latest_metrics_json: metrics_json,
            })
            .await
            {
                tracing::warn!(server_id = %server.id, %error, "failed to persist server heartbeat");
            }

            if let Err(error) = (ServerMetricsUpdated {
                server_id: server.id,
                last_seen_at: now_str,
                metrics,
            })
            .dispatch()
            .await
            {
                tracing::debug!(server_id = %server.id, %error, "failed to broadcast ServerMetricsUpdated");
            }
        }
        AgentMessage::RpcResponse { request_id, result } => {
            hub.resolve_rpc(&request_id, result).await;
        }
        AgentMessage::StreamChunk {
            stream_id,
            channel,
            data,
        } => {
            hub.forward_stream_chunk(&stream_id, channel, data).await;
        }
        AgentMessage::StreamClosed {
            stream_id,
            exit_code,
            error,
        } => {
            hub.close_stream(&stream_id, exit_code, error).await;
        }
        AgentMessage::Hello { .. } => {
            tracing::debug!(server_id = %server.id, "ignoring duplicate Hello frame");
        }
    }
}

async fn cleanup_session(hub: &AgentHub, server_id: laravel::str::Uuid, session_id: laravel::str::Uuid) {
    let was_active = hub.unregister_session(server_id, session_id).await;
    if !was_active {
        return;
    }

    if let Ok(Some(mut server)) = Server::find(server_id).await {
        let _ = update!(server {
            status: ServerStatus::Offline,
        })
        .await;

        let _ = (ServerStatusChanged {
            server_id,
            status: ServerStatus::Offline,
            hostname: server.hostname.clone(),
            agent_version: server.agent_version.clone(),
            os_name: server.os_name.clone(),
            arch: server.arch.clone(),
            cpu_cores: server.cpu_cores,
            total_memory_bytes: server.total_memory_bytes,
            docker_version: server.docker_version.clone(),
            last_seen_at: server.last_seen_at.map(|ts| ts.to_string()),
        })
        .dispatch()
        .await;
    }
}
