use std::time::Duration;

use crate::protocol::host::{HostCommand, SystemdAction, is_valid_systemd_unit};
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::json;

use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy};
use crate::services::AgentHub;

#[laravel::input]
#[validate(authorize(ServerPolicy::update, route))]
pub struct SystemdUnitActionInput {
    #[validate(required, one_of(["start", "stop", "restart", "reload"]))]
    pub op: String,
}

pub async fn store(
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, unit)): Params<(String, String)>,
    Valid(input): Valid<SystemdUnitActionInput>,
) -> laravel::Result<Response> {
    if !is_valid_systemd_unit(&unit) {
        invalid!(unit => "Invalid systemd unit name.");
    }

    let op = match input.op.as_str() {
        "start" => SystemdAction::Start,
        "stop" => SystemdAction::Stop,
        "restart" => SystemdAction::Restart,
        "reload" => SystemdAction::Reload,
        _ => return Err(laravel::abort(422)),
    };

    tracing::info!(server_id = %server.id, %unit, op = %input.op, "executing systemd unit action");

    match hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::SystemdAction { unit: unit.clone(), op }),
            Duration::from_secs(60),
        )
        .await
    {
        RpcResult::Ok { payload } => Ok(Json(json!({
            "ok": true,
            "unit": unit,
            "op": input.op,
            "payload": payload,
        }))
        .into_response()),
        RpcResult::Err { code, message } => {
            let status = rpc_error_status(&code);
            Ok((status, Json(json!({ "code": code, "message": message }))).into_response())
        }
    }
}
