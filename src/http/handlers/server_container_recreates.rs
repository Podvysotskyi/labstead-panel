use std::time::Duration;

use crate::protocol::docker::{ContainerCreateSpec, DockerCommand, RegistryAuth};
use crate::protocol::{RpcCommand, RpcResult};
use laravel::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_containers::parse_optional_json_body;
use crate::http::handlers::server_systemd_units::rpc_error_status;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Deserialize)]
pub struct RecreateContainerInput {
    #[serde(default)]
    pub spec: Option<ContainerCreateSpec>,
    #[serde(default = "default_true")]
    pub pull_image: bool,
    #[serde(default)]
    pub auth: Option<RegistryAuth>,
}

fn default_true() -> bool {
    true
}

impl Default for RecreateContainerInput {
    fn default() -> Self {
        Self {
            spec: None,
            pull_image: true,
            auth: None,
        }
    }
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
    request: Request,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;
    let input: RecreateContainerInput = parse_optional_json_body(&request)?;

    tracing::info!(
        server_id = %server.id,
        %container_id,
        pull_image = input.pull_image,
        has_custom_spec = input.spec.is_some(),
        "recreating Docker container"
    );

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::RecreateContainer {
                container_id,
                spec: input.spec.map(Box::new),
                pull_image: input.pull_image,
                auth: input.auth,
            }),
            Duration::from_secs(180),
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
