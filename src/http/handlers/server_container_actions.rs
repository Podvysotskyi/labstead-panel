use std::time::Duration;

use crate::protocol::docker::{ContainerAction, DockerCommand};
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy};
use crate::services::AgentHub;

#[laravel::input]
#[validate(authorize(ServerPolicy::update, route))]
pub struct ContainerActionInput {
    #[validate(required, one_of(["start", "stop", "restart", "pause", "unpause", "kill", "remove"]))]
    pub op: String,
    pub force: Option<bool>,
    pub remove_volumes: Option<bool>,
}

pub(crate) fn parse_container_action(op: &str, force: bool, remove_volumes: bool) -> Option<ContainerAction> {
    match op {
        "start" => Some(ContainerAction::Start),
        "stop" => Some(ContainerAction::Stop),
        "restart" => Some(ContainerAction::Restart),
        "pause" => Some(ContainerAction::Pause),
        "unpause" => Some(ContainerAction::Unpause),
        "kill" => Some(ContainerAction::Kill),
        "remove" => Some(ContainerAction::Remove { force, remove_volumes }),
        _ => None,
    }
}

pub async fn store(
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
    Valid(input): Valid<ContainerActionInput>,
) -> laravel::Result<Response> {
    let Some(op) = parse_container_action(
        &input.op,
        input.force.unwrap_or(false),
        input.remove_volumes.unwrap_or(false),
    ) else {
        return Err(laravel::abort(422));
    };

    tracing::info!(server_id = %server.id, %container_id, op = %input.op, "executing Docker container action");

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
        RpcResult::Ok { payload } => Ok(Json(json!({
            "ok": true,
            "container_id": container_id,
            "op": input.op,
            "payload": payload,
        }))
        .into_response()),
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}
