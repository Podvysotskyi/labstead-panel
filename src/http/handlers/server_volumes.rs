use std::time::Duration;

use crate::protocol::docker::{DockerCommand, VolumeInfo, is_valid_docker_name};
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
pub struct CreateVolumeInput {
    pub name: String,
}

#[laravel::query]
pub struct RemoveVolumeQuery {
    #[default]
    pub force: bool,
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
            RpcCommand::Docker(DockerCommand::ListVolumes),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let volumes: Vec<VolumeInfo> = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({ "volumes": volumes })).into_response())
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
    let input: CreateVolumeInput = parse_json_body(&request)?;

    let name = input.name.trim().to_owned();
    if !is_valid_docker_name(&name) {
        invalid!(name => "Volume name must start with an alphanumeric character and use only letters, numbers, _, ., or -.");
    }

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::CreateVolume { name }),
            Duration::from_secs(30),
        )
        .await
    {
        RpcResult::Ok { payload } => Ok((StatusCode::CREATED, Json(payload)).into_response()),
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
    Params((_, name)): Params<(String, String)>,
    Query(query): Query<RemoveVolumeQuery>,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::RemoveVolume {
                name,
                force: query.force,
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
