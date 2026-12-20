use std::time::Duration;

use crate::protocol::docker::DockerCommand;
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_containers::parse_optional_json_body;
use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Deserialize)]
pub struct StreamContainerLogsInput {
    #[serde(default)]
    pub tail: Option<u32>,
    #[serde(default = "default_true")]
    pub follow: bool,
}

impl Default for StreamContainerLogsInput {
    fn default() -> Self {
        Self {
            tail: None,
            follow: true,
        }
    }
}

fn default_true() -> bool {
    true
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    if !hub.is_connected(server.id).await {
        return Ok((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "code": crate::protocol::ERROR_CODE_SERVER_OFFLINE,
                "message": "Server agent is offline.",
            })),
        )
            .into_response());
    }

    let input: StreamContainerLogsInput = parse_optional_json_body(&request)?;
    let tail = Some(input.tail.unwrap_or(200).clamp(10, 5000));
    let stream_id = hub.start_reverb_stream(server.id).await;

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::StreamContainerLogs {
                stream_id: stream_id.clone(),
                container_id,
                tail,
                follow: input.follow,
            }),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { .. } => Ok(Json(json!({
            "stream_id": stream_id,
            "channel": format!("servers.{}.streams.{stream_id}", server.id),
        }))
        .into_response()),
        RpcResult::Err { code, message } => {
            hub.unregister_stream(&stream_id).await;
            Ok((
                rpc_error_status(&code),
                Json(json!({ "code": code, "message": message })),
            )
                .into_response())
        }
    }
}
