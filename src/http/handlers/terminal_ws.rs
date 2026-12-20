use std::sync::Arc;
use std::time::Duration;

use crate::protocol::docker::DockerCommand;
use crate::protocol::host::{HostCommand, TerminalResize};
use crate::protocol::{ControlMessage, RpcCommand, RpcResult};
use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use futures_util::{SinkExt, StreamExt};
use laravel::prelude::*;
use serde::{Deserialize, Serialize};

use crate::models::User;
use crate::services::agent_hub::{AgentHub, StreamEvent, TerminalTicket, TerminalTicketKind};

const MAX_TERMINAL_FRAME_BYTES: usize = 1024 * 1024;

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum BrowserTerminalMessage {
    Input { data: String },
    Resize { cols: u16, rows: u16 },
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ServerTerminalMessage {
    Output {
        data: String,
    },
    Closed {
        exit_code: Option<i32>,
        error: Option<String>,
    },
}

pub async fn connect(
    Authenticated(user): Authenticated<User>,
    Params(stream_id): Params<String>,
    ws: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> laravel::Result<Response> {
    let hub: Arc<AgentHub> = laravel::resolve::<AgentHub>().await?.into();
    let Some(ticket) = hub.redeem_terminal_ticket(&stream_id, user.id).await else {
        return Err(laravel::abort(403));
    };

    if !hub.is_connected(ticket.server_id).await {
        return Err(laravel::abort(409));
    }

    let Ok(ws) = ws else {
        return Err(laravel::abort(400));
    };

    Ok(ws
        .max_frame_size(MAX_TERMINAL_FRAME_BYTES)
        .max_message_size(MAX_TERMINAL_FRAME_BYTES)
        .on_upgrade(move |socket| handle_terminal_socket(socket, stream_id, ticket, hub))
        .into_response())
}

async fn handle_terminal_socket(socket: WebSocket, stream_id: String, ticket: TerminalTicket, hub: Arc<AgentHub>) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let mut stream_rx = hub.register_stream(stream_id.clone(), ticket.server_id).await;

    let open_command = match &ticket.kind {
        TerminalTicketKind::HostShell { shell } => RpcCommand::Host(HostCommand::OpenHostShell {
            stream_id: stream_id.clone(),
            shell: shell.clone(),
            cols: ticket.cols,
            rows: ticket.rows,
        }),
        TerminalTicketKind::ContainerExec {
            container_id,
            user,
            cmd,
        } => RpcCommand::Docker(DockerCommand::OpenContainerExec {
            stream_id: stream_id.clone(),
            container_id: container_id.clone(),
            user: user.clone(),
            cmd: cmd.clone(),
            cols: ticket.cols,
            rows: ticket.rows,
        }),
    };

    let open_result = hub.call(ticket.server_id, open_command, Duration::from_secs(15)).await;

    if let RpcResult::Err { code, message } = open_result {
        let payload = serde_json::to_string(&ServerTerminalMessage::Closed {
            exit_code: None,
            error: Some(format!("{code}: {message}")),
        })
        .unwrap_or_default();
        let _ = ws_tx.send(Message::Text(payload.into())).await;
        let _ = ws_tx.send(Message::Close(None)).await;
        hub.unregister_stream(&stream_id).await;
        return;
    }

    loop {
        tokio::select! {
            maybe_event = stream_rx.recv() => {
                match maybe_event {
                    Some(StreamEvent::Chunk { data, .. }) => {
                        if let Ok(text) = serde_json::to_string(&ServerTerminalMessage::Output { data })
                            && ws_tx.send(Message::Text(text.into())).await.is_err()
                        {
                            break;
                        }
                    }
                    Some(StreamEvent::Closed { exit_code, error }) => {
                        if let Ok(text) = serde_json::to_string(&ServerTerminalMessage::Closed { exit_code, error }) {
                            let _ = ws_tx.send(Message::Text(text.into())).await;
                        }
                        let _ = ws_tx.send(Message::Close(None)).await;
                        break;
                    }
                    None => {
                        let _ = ws_tx.send(Message::Close(None)).await;
                        break;
                    }
                }
            }
            incoming = ws_rx.next() => {
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        let control = match serde_json::from_str::<BrowserTerminalMessage>(&text) {
                            Ok(BrowserTerminalMessage::Input { data }) => {
                                ControlMessage::StreamInput {
                                    stream_id: stream_id.clone(),
                                    data,
                                }
                            }
                            Ok(BrowserTerminalMessage::Resize { cols, rows }) => {
                                ControlMessage::StreamResize {
                                    stream_id: stream_id.clone(),
                                    resize: TerminalResize {
                                        cols: cols.clamp(20, 400),
                                        rows: rows.clamp(5, 200),
                                    },
                                }
                            }
                            Err(_) => ControlMessage::StreamInput {
                                stream_id: stream_id.clone(),
                                data: text.to_string(),
                            },
                        };
                        if hub.send_control(ticket.server_id, control).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Ping(payload))) => {
                        if ws_tx.send(Message::Pong(payload)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => {
                        break;
                    }
                    Some(Ok(_)) => {}
                    Some(Err(_)) => {
                        break;
                    }
                }
            }
        }
    }

    let _ = hub
        .send_control(
            ticket.server_id,
            ControlMessage::StreamClose {
                stream_id: stream_id.clone(),
            },
        )
        .await;
    hub.unregister_stream(&stream_id).await;
}
