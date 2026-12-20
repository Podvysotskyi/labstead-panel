use std::time::Duration;

use crate::protocol::docker::DockerCommand;
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_containers::parse_json_body;
use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Deserialize)]
pub struct ConnectNetworkInput {
    pub container_id: String,
    #[serde(default)]
    pub aliases: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct DisconnectNetworkInput {
    pub container_id: String,
    #[serde(default)]
    pub force: bool,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, network_id)): Params<(String, String)>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;
    let input: ConnectNetworkInput = parse_json_body(&request)?;

    let container_id = input.container_id.trim().to_owned();
    if container_id.is_empty() {
        invalid!(container_id => "Container ID is required.");
    }

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::ConnectContainerToNetwork {
                network_id,
                container_id,
                aliases: input.aliases,
            }),
            Duration::from_secs(30),
        )
        .await
    {
        RpcResult::Ok { payload } => Ok(Json(payload).into_response()),
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, network_id)): Params<(String, String)>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;
    let input: DisconnectNetworkInput = parse_json_body(&request)?;

    let container_id = input.container_id.trim().to_owned();
    if container_id.is_empty() {
        invalid!(container_id => "Container ID is required.");
    }

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::DisconnectContainerFromNetwork {
                network_id,
                container_id,
                force: input.force,
            }),
            Duration::from_secs(30),
        )
        .await
    {
        RpcResult::Ok { payload } => Ok(Json(payload).into_response()),
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}
