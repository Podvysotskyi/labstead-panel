use std::time::Duration;

use crate::protocol::docker::{DockerCommand, PruneResult, SystemDfInfo};
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_containers::parse_json_body;
use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Default, Deserialize)]
pub struct DockerPruneInput {
    #[serde(default)]
    pub containers: bool,
    #[serde(default)]
    pub images: bool,
    #[serde(default)]
    pub volumes: bool,
    #[serde(default)]
    pub networks: bool,
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::SystemDf),
            Duration::from_secs(30),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let df: SystemDfInfo = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({ "df": df })).into_response())
        }
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;
    let input: DockerPruneInput = parse_json_body(&request)?;

    tracing::info!(
        server_id = %server.id,
        containers = input.containers,
        images = input.images,
        volumes = input.volumes,
        networks = input.networks,
        "running Docker system prune"
    );

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::Prune {
                containers: input.containers,
                images: input.images,
                volumes: input.volumes,
                networks: input.networks,
            }),
            Duration::from_secs(120),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let result: PruneResult = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({ "result": result })).into_response())
        }
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}
