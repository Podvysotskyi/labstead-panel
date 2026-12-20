use std::time::Duration;

use crate::protocol::host::HostCommand;
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::json;

use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy};
use crate::services::AgentHub;

#[laravel::input]
#[validate(authorize(ServerPolicy::update, route))]
pub struct RebootServerInput {
    pub confirm: bool,
}

pub async fn store(
    hub: Inject<AgentHub>,
    server: Server,
    Valid(input): Valid<RebootServerInput>,
) -> laravel::Result<Response> {
    if !input.confirm {
        invalid!(confirm => "Explicit confirmation is required before rebooting a server.");
    }

    tracing::warn!(server_id = %server.id, server_name = %server.name, "triggering host reboot");

    match hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::Reboot),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { .. } => Ok(Json(json!({
            "ok": true,
            "message": format!("Reboot initiated on {}.", server.name),
        }))
        .into_response()),
        RpcResult::Err { code, message } => {
            let status = rpc_error_status(&code);
            Ok((status, Json(json!({ "code": code, "message": message }))).into_response())
        }
    }
}
