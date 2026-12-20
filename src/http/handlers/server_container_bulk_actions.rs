use std::time::Duration;

use crate::protocol::docker::DockerCommand;
use crate::protocol::{ERROR_CODE_CONFLICT, RpcCommand, RpcResult};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_container_actions::parse_container_action;
use crate::http::handlers::server_containers::parse_json_body;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Deserialize)]
pub struct BulkContainerActionInput {
    pub container_ids: Vec<String>,
    pub op: String,
    #[serde(default)]
    pub force: bool,
    #[serde(default)]
    pub remove_volumes: bool,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;
    let input: BulkContainerActionInput = parse_json_body(&request)?;

    if input.container_ids.is_empty() {
        invalid!(container_ids => "Select at least one container.");
    }

    let Some(op) = parse_container_action(&input.op, input.force, input.remove_volumes) else {
        invalid!(op => "Unsupported bulk container action.");
    };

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

    let mut succeeded = Vec::new();
    let mut skipped_protected = Vec::new();
    let mut failed = Vec::new();

    for container_id in input.container_ids {
        match hub
            .call(
                server.id,
                RpcCommand::Docker(DockerCommand::ContainerAction {
                    container_id: container_id.clone(),
                    op,
                }),
                Duration::from_secs(60),
            )
            .await
        {
            RpcResult::Ok { .. } => succeeded.push(container_id),
            RpcResult::Err { code, message } if code == ERROR_CODE_CONFLICT && message.contains("Control Plane") => {
                skipped_protected.push(container_id);
            }
            RpcResult::Err { message, .. } => {
                failed.push(json!({ "container_id": container_id, "message": message }));
            }
        }
    }

    Ok(Json(json!({
        "op": input.op,
        "succeeded": succeeded,
        "skipped_protected": skipped_protected,
        "failed": failed,
    }))
    .into_response())
}
