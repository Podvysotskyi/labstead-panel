use std::time::Duration;

use crate::protocol::host::{HostCommand, SystemdUnit};
use crate::protocol::{ERROR_CODE_RPC_TIMEOUT, ERROR_CODE_SERVER_OFFLINE, RpcCommand, RpcResult};
use laravel::prelude::*;
use serde_json::json;

use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

pub async fn index(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    match hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::ListSystemdUnits),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let units: Vec<SystemdUnit> = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({ "units": units })).into_response())
        }
        RpcResult::Err { code, message } => {
            let status = rpc_error_status(&code);
            Ok((status, Json(json!({ "code": code, "message": message }))).into_response())
        }
    }
}

pub(crate) fn rpc_error_status(code: &str) -> StatusCode {
    match code {
        ERROR_CODE_SERVER_OFFLINE => StatusCode::SERVICE_UNAVAILABLE,
        ERROR_CODE_RPC_TIMEOUT => StatusCode::GATEWAY_TIMEOUT,
        crate::protocol::ERROR_CODE_INVALID_INPUT => StatusCode::UNPROCESSABLE_ENTITY,
        crate::protocol::ERROR_CODE_NOT_FOUND => StatusCode::NOT_FOUND,
        crate::protocol::ERROR_CODE_CONFLICT => StatusCode::CONFLICT,
        _ => StatusCode::BAD_GATEWAY,
    }
}
