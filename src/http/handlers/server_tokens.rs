use laravel::model::update;
use laravel::prelude::*;

use crate::http::handlers::servers::{self, FLASH_ENROLLMENT_SERVER_ID, FLASH_ENROLLMENT_TOKEN};
use crate::models::{Server, ServerPolicy, ServerStatus, User};
use crate::services::AgentHub;

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    mut server: Server,
) -> laravel::Result<Redirect> {
    user.authorize(ServerPolicy::update, &server).await?;

    let (raw_token, token_hash, token_prefix) = Server::generate_token();

    update!(server {
        token_hash: &token_hash,
        token_prefix: &token_prefix,
        status: ServerStatus::Offline,
    })
    .await?;

    hub.disconnect(server.id).await;

    tracing::info!(server_id = %server.id, server_name = %server.name, "rotated server agent token");

    Ok(redirect!(servers::show, &server)
        .with(FLASH_ENROLLMENT_TOKEN, raw_token)
        .with(FLASH_ENROLLMENT_SERVER_ID, server.id.to_string())
        .with("status", "Agent token rotated. Previous agent session disconnected."))
}
