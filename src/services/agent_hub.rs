use std::collections::HashMap;
use std::time::Duration;

use crate::protocol::{
    ControlMessage, ERROR_CODE_RPC_TIMEOUT, ERROR_CODE_SERVER_DISCONNECTED, ERROR_CODE_SERVER_OFFLINE, RpcCommand,
    RpcResult, StreamChannel,
};
use laravel::prelude::*;
use laravel::str::{self, Uuid};
use laravel::time::Timestamp;
use tokio::sync::{Mutex, RwLock, mpsc, oneshot};

use crate::events::{StreamChunkReceived, StreamClosed};

pub const STREAM_CHANNEL_CAPACITY: usize = 256;
pub const TERMINAL_TICKET_TTL_SECS: i64 = 30;
pub const DEFAULT_HEARTBEAT_INTERVAL_SECS: u64 = 10;

#[derive(Debug, Clone)]
pub enum StreamEvent {
    Chunk {
        channel: StreamChannel,
        data: String,
    },
    Closed {
        exit_code: Option<i32>,
        error: Option<String>,
    },
}

#[derive(Debug, Clone)]
pub enum TerminalTicketKind {
    HostShell {
        shell: Option<String>,
    },
    ContainerExec {
        container_id: String,
        user: Option<String>,
        cmd: Vec<String>,
    },
}

#[derive(Debug, Clone)]
pub struct TerminalTicket {
    pub server_id: Uuid,
    pub user_id: Uuid,
    pub kind: TerminalTicketKind,
    pub cols: u16,
    pub rows: u16,
    pub expires_at: Timestamp,
}

struct AgentSession {
    session_id: Uuid,
    tx: mpsc::Sender<ControlMessage>,
    close_tx: Mutex<Option<oneshot::Sender<()>>>,
}

struct PendingRpc {
    server_id: Uuid,
    tx: oneshot::Sender<RpcResult>,
}

struct ActiveStream {
    server_id: Uuid,
    tx: mpsc::Sender<StreamEvent>,
}

pub struct AgentHub {
    sessions: RwLock<HashMap<Uuid, AgentSession>>,
    pending_rpcs: Mutex<HashMap<String, PendingRpc>>,
    terminal_tickets: Mutex<HashMap<String, TerminalTicket>>,
    active_streams: Mutex<HashMap<String, ActiveStream>>,
}

impl Default for AgentHub {
    fn default() -> Self {
        Self::new()
    }
}

impl AgentHub {
    pub fn new() -> Self {
        Self {
            sessions: RwLock::new(HashMap::new()),
            pending_rpcs: Mutex::new(HashMap::new()),
            terminal_tickets: Mutex::new(HashMap::new()),
            active_streams: Mutex::new(HashMap::new()),
        }
    }

    /// Registers a newly connected agent session and terminates any previous session for the same server.
    pub async fn register_session(
        &self,
        server_id: Uuid,
    ) -> (Uuid, mpsc::Receiver<ControlMessage>, oneshot::Receiver<()>) {
        let session_id = str::uuid7();
        let (tx, rx) = mpsc::channel(STREAM_CHANNEL_CAPACITY);
        let (close_tx, close_rx) = oneshot::channel();

        let previous = {
            let mut sessions = self.sessions.write().await;
            sessions.insert(
                server_id,
                AgentSession {
                    session_id,
                    tx,
                    close_tx: Mutex::new(Some(close_tx)),
                },
            )
        };

        if let Some(prev) = previous
            && let Some(prev_close) = prev.close_tx.lock().await.take()
        {
            let _ = prev_close.send(());
        }

        (session_id, rx, close_rx)
    }

    /// Unregisters a session if it is still the active session for `server_id`.
    /// Returns `true` if the server no longer has an active session.
    pub async fn unregister_session(&self, server_id: Uuid, session_id: Uuid) -> bool {
        let removed = {
            let mut sessions = self.sessions.write().await;
            if sessions
                .get(&server_id)
                .is_some_and(|session| session.session_id == session_id)
            {
                sessions.remove(&server_id);
                true
            } else {
                false
            }
        };

        if !removed {
            return false;
        }

        self.fail_pending_for_server(server_id, ERROR_CODE_SERVER_DISCONNECTED)
            .await;
        self.close_streams_for_server(server_id, "Server agent disconnected")
            .await;

        true
    }

    /// Immediately disconnects an active agent session (e.g., on token rotation or server deletion).
    pub async fn disconnect(&self, server_id: Uuid) {
        let removed = {
            let mut sessions = self.sessions.write().await;
            sessions.remove(&server_id)
        };

        if let Some(session) = removed
            && let Some(close_tx) = session.close_tx.lock().await.take()
        {
            let _ = close_tx.send(());
        }

        self.fail_pending_for_server(server_id, ERROR_CODE_SERVER_DISCONNECTED)
            .await;
        self.close_streams_for_server(server_id, "Server session disconnected")
            .await;
    }

    pub async fn is_connected(&self, server_id: Uuid) -> bool {
        self.sessions.read().await.contains_key(&server_id)
    }

    pub async fn send_control(&self, server_id: Uuid, message: ControlMessage) -> Result<(), &'static str> {
        let tx = {
            let sessions = self.sessions.read().await;
            sessions.get(&server_id).map(|session| session.tx.clone())
        };

        let Some(tx) = tx else {
            return Err(ERROR_CODE_SERVER_OFFLINE);
        };

        tx.send(message).await.map_err(|_| ERROR_CODE_SERVER_DISCONNECTED)
    }

    pub async fn call(&self, server_id: Uuid, command: RpcCommand, timeout: Duration) -> RpcResult {
        let tx = {
            let sessions = self.sessions.read().await;
            sessions.get(&server_id).map(|session| session.tx.clone())
        };

        let Some(tx) = tx else {
            return RpcResult::err(ERROR_CODE_SERVER_OFFLINE, "Server agent is offline.");
        };

        let request_id = str::ulid().to_string();
        let (resp_tx, resp_rx) = oneshot::channel();

        {
            let mut pending = self.pending_rpcs.lock().await;
            pending.insert(request_id.clone(), PendingRpc { server_id, tx: resp_tx });
        }

        let send_result = tx
            .send(ControlMessage::RpcRequest {
                request_id: request_id.clone(),
                command: Box::new(command),
            })
            .await;

        if send_result.is_err() {
            let mut pending = self.pending_rpcs.lock().await;
            pending.remove(&request_id);
            return RpcResult::err(
                ERROR_CODE_SERVER_DISCONNECTED,
                "Server agent disconnected before receiving request.",
            );
        }

        match tokio::time::timeout(timeout, resp_rx).await {
            Ok(Ok(result)) => result,
            Ok(Err(_)) => RpcResult::err(
                ERROR_CODE_SERVER_DISCONNECTED,
                "Server agent disconnected while handling request.",
            ),
            Err(_) => {
                let mut pending = self.pending_rpcs.lock().await;
                pending.remove(&request_id);
                RpcResult::err(
                    ERROR_CODE_RPC_TIMEOUT,
                    format!("Agent RPC timed out after {}s.", timeout.as_secs()),
                )
            }
        }
    }

    pub async fn resolve_rpc(&self, request_id: &str, result: RpcResult) {
        let pending = {
            let mut map = self.pending_rpcs.lock().await;
            map.remove(request_id)
        };

        if let Some(entry) = pending {
            let _ = entry.tx.send(result);
        }
    }

    pub async fn issue_terminal_ticket(
        &self,
        server_id: Uuid,
        user_id: Uuid,
        shell: Option<String>,
        cols: u16,
        rows: u16,
    ) -> String {
        self.insert_terminal_ticket(server_id, user_id, TerminalTicketKind::HostShell { shell }, cols, rows)
            .await
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn issue_container_exec_ticket(
        &self,
        server_id: Uuid,
        user_id: Uuid,
        container_id: String,
        user: Option<String>,
        cmd: Vec<String>,
        cols: u16,
        rows: u16,
    ) -> String {
        self.insert_terminal_ticket(
            server_id,
            user_id,
            TerminalTicketKind::ContainerExec {
                container_id,
                user,
                cmd,
            },
            cols,
            rows,
        )
        .await
    }

    async fn insert_terminal_ticket(
        &self,
        server_id: Uuid,
        user_id: Uuid,
        kind: TerminalTicketKind,
        cols: u16,
        rows: u16,
    ) -> String {
        let stream_id = format!("term_{}", str::ulid());
        let now: Timestamp = laravel::now().into();
        let expires_at: Timestamp = (laravel::now() + TERMINAL_TICKET_TTL_SECS.seconds()).into();

        let mut tickets = self.terminal_tickets.lock().await;
        tickets.retain(|_, ticket| ticket.expires_at > now);
        tickets.insert(
            stream_id.clone(),
            TerminalTicket {
                server_id,
                user_id,
                kind,
                cols: cols.clamp(20, 400),
                rows: rows.clamp(5, 200),
                expires_at,
            },
        );

        stream_id
    }

    /// Registers a unidirectional server stream whose chunks are broadcast over Reverb
    /// (`private-servers.{server_id}.streams.{stream_id}`).
    pub async fn start_reverb_stream(&self, server_id: Uuid) -> String {
        let stream_id = format!("str_{}", str::ulid());
        let mut rx = self.register_stream(stream_id.clone(), server_id).await;
        let stream_id_task = stream_id.clone();

        tokio::spawn(async move {
            while let Some(event) = rx.recv().await {
                match event {
                    StreamEvent::Chunk { channel, data } => {
                        let _ = (StreamChunkReceived {
                            server_id,
                            stream_id: stream_id_task.clone(),
                            channel,
                            data,
                        })
                        .dispatch()
                        .await;
                    }
                    StreamEvent::Closed { exit_code, error } => {
                        let _ = (StreamClosed {
                            server_id,
                            stream_id: stream_id_task.clone(),
                            exit_code,
                            error,
                        })
                        .dispatch()
                        .await;
                        break;
                    }
                }
            }
        });

        stream_id
    }

    /// Instructs the agent to close an active stream and cleans up its local forwarder.
    pub async fn cancel_stream(&self, server_id: Uuid, stream_id: &str) {
        let _ = self
            .send_control(
                server_id,
                ControlMessage::StreamClose {
                    stream_id: stream_id.to_owned(),
                },
            )
            .await;
        self.unregister_stream(stream_id).await;
    }

    pub async fn redeem_terminal_ticket(&self, stream_id: &str, user_id: Uuid) -> Option<TerminalTicket> {
        let now: Timestamp = laravel::now().into();
        let mut tickets = self.terminal_tickets.lock().await;
        tickets.retain(|_, ticket| ticket.expires_at > now);

        let ticket = tickets.remove(stream_id)?;
        if ticket.user_id != user_id || ticket.expires_at < now {
            return None;
        }

        Some(ticket)
    }

    pub async fn register_stream(&self, stream_id: String, server_id: Uuid) -> mpsc::Receiver<StreamEvent> {
        let (tx, rx) = mpsc::channel(STREAM_CHANNEL_CAPACITY);
        let mut streams = self.active_streams.lock().await;
        streams.insert(stream_id, ActiveStream { server_id, tx });
        rx
    }

    pub async fn unregister_stream(&self, stream_id: &str) {
        let mut streams = self.active_streams.lock().await;
        streams.remove(stream_id);
    }

    pub async fn forward_stream_chunk(&self, stream_id: &str, channel: StreamChannel, data: String) {
        let tx = {
            let streams = self.active_streams.lock().await;
            streams.get(stream_id).map(|stream| stream.tx.clone())
        };

        if let Some(tx) = tx {
            let _ = tx.try_send(StreamEvent::Chunk { channel, data });
        }
    }

    pub async fn close_stream(&self, stream_id: &str, exit_code: Option<i32>, error: Option<String>) {
        let stream = {
            let mut streams = self.active_streams.lock().await;
            streams.remove(stream_id)
        };

        if let Some(stream) = stream {
            let _ = stream.tx.send(StreamEvent::Closed { exit_code, error }).await;
        }
    }

    async fn fail_pending_for_server(&self, server_id: Uuid, code: &str) {
        let to_fail: Vec<PendingRpc> = {
            let mut pending = self.pending_rpcs.lock().await;
            let keys: Vec<String> = pending
                .iter()
                .filter(|(_, entry)| entry.server_id == server_id)
                .map(|(k, _)| k.clone())
                .collect();
            keys.into_iter().filter_map(|key| pending.remove(&key)).collect()
        };

        for entry in to_fail {
            let _ = entry.tx.send(RpcResult::err(
                code,
                "Server agent disconnected while handling request.",
            ));
        }
    }

    async fn close_streams_for_server(&self, server_id: Uuid, reason: &str) {
        let streams: Vec<ActiveStream> = {
            let mut map = self.active_streams.lock().await;
            let keys: Vec<String> = map
                .iter()
                .filter(|(_, entry)| entry.server_id == server_id)
                .map(|(k, _)| k.clone())
                .collect();
            keys.into_iter().filter_map(|key| map.remove(&key)).collect()
        };

        for stream in streams {
            let _ = stream
                .tx
                .send(StreamEvent::Closed {
                    exit_code: None,
                    error: Some(reason.to_owned()),
                })
                .await;
        }
    }
}
