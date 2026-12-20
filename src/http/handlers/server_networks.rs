use std::collections::BTreeMap;
use std::time::Duration;

use crate::protocol::docker::{DockerCommand, NetworkInfo, is_protected_network_name, is_valid_docker_name};
use crate::protocol::{ERROR_CODE_CONFLICT, RpcCommand, RpcResult};
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_containers::parse_json_body;
use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{DockerNetwork, DockerNetworkDriver, DockerNetworkPolicy, Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Deserialize)]
pub struct CreateNetworkInput {
    pub name: String,
    #[serde(default)]
    pub driver: DockerNetworkDriver,
    #[serde(default)]
    pub subnet: Option<String>,
    #[serde(default)]
    pub gateway: Option<String>,
    #[serde(default)]
    pub is_internal: bool,
    #[serde(default = "default_true")]
    pub is_attachable: bool,
}

fn default_true() -> bool {
    true
}

pub async fn index(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    let saved = DockerNetwork::query()
        .filter(DockerNetwork::server_id.eq(server.id))
        .order_by(DockerNetwork::name.asc())
        .get()
        .await?;
    let saved_summaries: Vec<_> = saved.iter().map(DockerNetwork::summary).collect();

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::ListNetworks),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let networks: Vec<NetworkInfo> = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({
                "networks": networks,
                "managed_records": saved_summaries,
            }))
            .into_response())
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
    user.authorize(DockerNetworkPolicy::create, ()).await?;
    let input: CreateNetworkInput = parse_json_body(&request)?;

    let name = input.name.trim().to_owned();
    if !is_valid_docker_name(&name) {
        invalid!(name => "Network name must start with an alphanumeric character and use only letters, numbers, _, ., or -.");
    }
    if is_protected_network_name(&name) {
        invalid!(name => "Cannot create a reserved Docker network name.");
    }

    let duplicate = DockerNetwork::query()
        .filter(DockerNetwork::server_id.eq(server.id))
        .filter(DockerNetwork::name.eq(&name))
        .exists()
        .await?;
    if duplicate {
        invalid!(name => "A managed Docker network with this name already exists on this server.");
    }

    let subnet = input
        .subnet
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let gateway = input
        .gateway
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    let mut labels = BTreeMap::new();
    labels.insert("labstead.network.managed".to_owned(), "true".to_owned());

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::CreateNetwork {
                name: name.clone(),
                driver: Some(input.driver.as_str().to_owned()),
                subnet: subnet.clone(),
                gateway: gateway.clone(),
                internal: input.is_internal,
                attachable: input.is_attachable,
                labels,
            }),
            Duration::from_secs(30),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let record = create!(DockerNetwork {
                server_id: server.id,
                name,
                driver: input.driver,
                subnet,
                gateway,
                is_internal: input.is_internal,
                is_attachable: input.is_attachable,
            })
            .await?;

            Ok((
                StatusCode::CREATED,
                Json(json!({
                    "network": payload,
                    "record": record.summary(),
                })),
            )
                .into_response())
        }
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
    Params((_, network_ref)): Params<(String, String)>,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;

    if is_protected_network_name(&network_ref) {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({
                "code": ERROR_CODE_CONFLICT,
                "message": "Built-in Docker networks and paas-proxy cannot be removed.",
            })),
        )
            .into_response());
    }

    // Look up network name first if an ID was supplied so we can remove the matching SQLite record cleanly.
    let inspected_name = match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::InspectNetwork {
                network_id: network_ref.clone(),
            }),
            Duration::from_secs(10),
        )
        .await
    {
        RpcResult::Ok { payload } => serde_json::from_value::<NetworkInfo>(payload).ok().map(|n| n.name),
        RpcResult::Err { .. } => None,
    };

    if let Some(ref name) = inspected_name
        && is_protected_network_name(name)
    {
        return Ok((
            StatusCode::CONFLICT,
            Json(json!({
                "code": ERROR_CODE_CONFLICT,
                "message": "Built-in Docker networks and paas-proxy cannot be removed.",
            })),
        )
            .into_response());
    }

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::RemoveNetwork {
                network_id: network_ref.clone(),
            }),
            Duration::from_secs(30),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let match_name = inspected_name.unwrap_or(network_ref);
            let _ = DockerNetwork::query()
                .filter(DockerNetwork::server_id.eq(server.id))
                .filter(DockerNetwork::name.eq(&match_name))
                .delete()
                .await;

            Ok(Json(payload).into_response())
        }
        RpcResult::Err { code, message } => Ok((
            rpc_error_status(&code),
            Json(json!({ "code": code, "message": message })),
        )
            .into_response()),
    }
}
