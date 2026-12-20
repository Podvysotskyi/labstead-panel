use std::time::Duration;

use crate::protocol::docker::{ContainerTopResult, DockerCommand};
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

pub async fn index(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::ContainerTop { container_id }),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let top: ContainerTopResult = serde_json::from_value(payload).unwrap_or(ContainerTopResult {
                titles: Vec::new(),
                processes: Vec::new(),
            });
            Ok(Json(json!({ "top": top })).into_response())
        }
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}
