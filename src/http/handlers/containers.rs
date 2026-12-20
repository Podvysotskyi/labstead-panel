use std::time::Duration;

use crate::protocol::docker::{ContainerInfo, DockerCommand};
use crate::protocol::{RpcCommand, RpcResult};
use futures_util::future::join_all;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{DockerNetwork, Server, ServerPolicy, ServerStatus, User};
use crate::services::AgentHub;

#[derive(Debug, Serialize)]
pub struct FleetContainerItem {
    pub server_id: String,
    pub server_name: String,
    #[serde(flatten)]
    pub container: ContainerInfo,
}

#[derive(Debug, Serialize)]
pub struct FleetServerOption {
    pub id: String,
    pub name: String,
    pub status: ServerStatus,
    pub online: bool,
    pub error: Option<String>,
    pub custom_networks: Vec<String>,
}

pub async fn index(Authenticated(user): Authenticated<User>, hub: Inject<AgentHub>) -> laravel::Result<Page> {
    user.authorize(ServerPolicy::view_any, ()).await?;

    let servers = Server::query().order_by(Server::name.asc()).get().await?;
    let all_custom_networks = DockerNetwork::query().order_by(DockerNetwork::name.asc()).get().await?;

    let futures = servers.into_iter().map(|server| {
        let hub = hub.clone();
        let custom_networks: Vec<String> = all_custom_networks
            .iter()
            .filter(|n| n.server_id == server.id)
            .map(|n| n.name.clone())
            .collect();

        async move {
            let connected = hub.is_connected(server.id).await;
            if !connected {
                return (
                    FleetServerOption {
                        id: server.id.to_string(),
                        name: server.name,
                        status: server.status,
                        online: false,
                        error: None,
                        custom_networks,
                    },
                    Vec::new(),
                );
            }

            match hub
                .call(
                    server.id,
                    RpcCommand::Docker(DockerCommand::ListContainers { all: true }),
                    Duration::from_secs(15),
                )
                .await
            {
                RpcResult::Ok { payload } => {
                    let list: Vec<ContainerInfo> = serde_json::from_value(payload).unwrap_or_default();
                    let server_id = server.id.to_string();
                    let server_name = server.name.clone();
                    let items = list
                        .into_iter()
                        .map(|container| FleetContainerItem {
                            server_id: server_id.clone(),
                            server_name: server_name.clone(),
                            container,
                        })
                        .collect();
                    (
                        FleetServerOption {
                            id: server_id,
                            name: server_name,
                            status: ServerStatus::Online,
                            online: true,
                            error: None,
                            custom_networks,
                        },
                        items,
                    )
                }
                RpcResult::Err { message, .. } => (
                    FleetServerOption {
                        id: server.id.to_string(),
                        name: server.name,
                        status: ServerStatus::Online,
                        online: true,
                        error: Some(message),
                        custom_networks,
                    },
                    Vec::new(),
                ),
            }
        }
    });

    let results = join_all(futures).await;
    let mut server_options = Vec::with_capacity(results.len());
    let mut containers = Vec::new();
    for (srv, items) in results {
        server_options.push(srv);
        containers.extend(items);
    }

    Ok(inertia::render(
        "Containers/Index",
        props! {
            servers => server_options,
            containers => containers,
        },
    ))
}
