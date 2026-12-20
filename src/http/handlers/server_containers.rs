use std::collections::BTreeMap;
use std::time::Duration;

use crate::protocol::docker::{
    ContainerCreateSpec, ContainerInfo, ContainerInspectDetail, DockerCommand, PortBinding, RegistryAuth,
    RestartPolicy, VolumeMount, is_valid_docker_name,
};
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::json;

use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

pub(crate) fn parse_json_body<T: DeserializeOwned>(request: &Request) -> laravel::Result<T> {
    let bytes = request.content().ok_or_else(|| laravel::abort(400))?;
    if bytes.is_empty() {
        return Err(laravel::abort(400));
    }
    serde_json::from_slice(bytes).map_err(|_| laravel::abort(422))
}

pub(crate) fn parse_optional_json_body<T: DeserializeOwned + Default>(request: &Request) -> laravel::Result<T> {
    match request.content() {
        Some(bytes) if !bytes.iter().all(u8::is_ascii_whitespace) => {
            serde_json::from_slice(bytes).map_err(|_| laravel::abort(422))
        }
        _ => Ok(T::default()),
    }
}

#[derive(Debug, Deserialize)]
pub struct CreateContainerInput {
    pub name: String,
    pub image: String,
    #[serde(default)]
    pub pull_image: bool,
    #[serde(default)]
    pub auth: Option<RegistryAuth>,
    #[serde(default)]
    pub cmd: Option<Vec<String>>,
    #[serde(default)]
    pub entrypoint: Option<Vec<String>>,
    #[serde(default)]
    pub env: Vec<String>,
    #[serde(default)]
    pub ports: Vec<PortBinding>,
    #[serde(default)]
    pub mounts: Vec<VolumeMount>,
    #[serde(default)]
    pub networks: Vec<String>,
    #[serde(default)]
    pub devices: Vec<String>,
    #[serde(default)]
    pub restart_policy: RestartPolicy,
    #[serde(default)]
    pub memory_limit_bytes: Option<i64>,
    #[serde(default)]
    pub nano_cpus: Option<i64>,
    #[serde(default)]
    pub privileged: bool,
    #[serde(default)]
    pub labels: BTreeMap<String, String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateContainerInput {
    #[serde(default)]
    pub restart_policy: Option<RestartPolicy>,
    #[serde(default)]
    pub memory_limit_bytes: Option<i64>,
    #[serde(default)]
    pub nano_cpus: Option<i64>,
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
            RpcCommand::Docker(DockerCommand::ListContainers { all: true }),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let containers: Vec<ContainerInfo> = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({ "containers": containers })).into_response())
        }
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::InspectContainer { container_id }),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let detail: ContainerInspectDetail = match serde_json::from_value(payload.clone()) {
                Ok(parsed) => parsed,
                Err(_) => return Ok(Json(json!({ "container": payload })).into_response()),
            };
            Ok(Json(json!({ "container": detail })).into_response())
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
    let input: CreateContainerInput = parse_json_body(&request)?;

    let name = input.name.trim().to_owned();
    let image = input.image.trim().to_owned();

    if !is_valid_docker_name(&name) {
        invalid!(name => "Container name must start with an alphanumeric character and use only letters, numbers, _, ., or -.");
    }
    if image.is_empty() {
        invalid!(image => "Container image is required.");
    }

    let spec = ContainerCreateSpec {
        name: name.clone(),
        image,
        pull_image: input.pull_image,
        auth: input.auth,
        cmd: input.cmd,
        entrypoint: input.entrypoint,
        env: input.env,
        ports: input.ports,
        mounts: input.mounts,
        networks: input.networks,
        devices: input.devices,
        restart_policy: input.restart_policy,
        memory_limit_bytes: input.memory_limit_bytes,
        nano_cpus: input.nano_cpus,
        privileged: input.privileged,
        labels: input.labels,
    };

    tracing::info!(server_id = %server.id, %name, "creating standalone Docker container");

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::CreateAndStartContainer(Box::new(spec))),
            Duration::from_secs(120),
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

pub async fn update(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;
    let input: UpdateContainerInput = parse_json_body(&request)?;

    if input.restart_policy.is_none() && input.memory_limit_bytes.is_none() && input.nano_cpus.is_none() {
        invalid!(restart_policy => "Provide at least one field to update.");
    }

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::UpdateContainer {
                container_id,
                restart_policy: input.restart_policy,
                memory_limit_bytes: input.memory_limit_bytes,
                nano_cpus: input.nano_cpus,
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
