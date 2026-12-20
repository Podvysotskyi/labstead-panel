use laravel::prelude::*;
use serde_json::json;

use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, stream_id)): Params<(String, String)>,
) -> laravel::Result<Response> {
    user.authorize(ServerPolicy::view, &server).await?;

    hub.cancel_stream(server.id, &stream_id).await;

    Ok(Json(json!({ "closed": true, "stream_id": stream_id })).into_response())
}
