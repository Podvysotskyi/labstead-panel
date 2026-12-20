use std::time::Duration;

use crate::protocol::docker::{DockerCommand, ImageInfo, RegistryAuth};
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
pub struct PullImageInput {
    pub image: String,
    #[serde(default)]
    pub auth: Option<RegistryAuth>,
}

#[laravel::query]
pub struct RemoveImageQuery {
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
            RpcCommand::Docker(DockerCommand::ListImages),
            Duration::from_secs(15),
        )
        .await
    {
        RpcResult::Ok { payload } => {
            let images: Vec<ImageInfo> = serde_json::from_value(payload).unwrap_or_default();
            Ok(Json(json!({ "images": images })).into_response())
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
    let input: PullImageInput = parse_json_body(&request)?;

    let image = input.image.trim().to_owned();
    if image.is_empty() {
        invalid!(image => "Image reference is required (e.g. nginx:alpine).");
    }

    if !hub.is_connected(server.id).await {
        return Ok((
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "code": crate::protocol::ERROR_CODE_SERVER_OFFLINE,
                "message": "Server agent is offline.",
            })),
        )
            .into_response());
    }

    let stream_id = hub.start_reverb_stream(server.id).await;
    let hub_clone = hub.clone();
    let server_id = server.id;
    let stream_id_clone = stream_id.clone();
    let image_clone = image.clone();
    let auth = input.auth;

    tracing::info!(%server_id, image = %image, "starting streamed Docker image pull");

    tokio::spawn(async move {
        let res = hub_clone
            .call(
                server_id,
                RpcCommand::Docker(DockerCommand::PullImage {
                    stream_id: stream_id_clone.clone(),
                    image: image_clone,
                    auth,
                }),
                Duration::from_secs(900),
            )
            .await;

        if let RpcResult::Err { message, .. } = res {
            hub_clone.close_stream(&stream_id_clone, Some(1), Some(message)).await;
        }
    });

    Ok((
        StatusCode::ACCEPTED,
        Json(json!({
            "image": image,
            "stream_id": stream_id,
            "channel": format!("servers.{}.streams.{stream_id}", server.id),
        })),
    )
        .into_response())
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, image_id)): Params<(String, String)>,
    Query(query): Query<RemoveImageQuery>,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::update, &server).await?;

    match hub
        .call(
            server.id,
            RpcCommand::Docker(DockerCommand::RemoveImage {
                image_id,
                force: query.force,
            }),
            Duration::from_secs(60),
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
