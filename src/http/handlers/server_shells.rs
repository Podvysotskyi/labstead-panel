use laravel::prelude::*;
use serde_json::json;

use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[laravel::input]
#[validate(authorize(ServerPolicy::update, route))]
pub struct OpenHostShellInput {
    #[validate(max_length(128))]
    pub shell: Option<String>,
    #[validate(min_value(20), max_value(400))]
    pub cols: Option<u16>,
    #[validate(min_value(5), max_value(200))]
    pub rows: Option<u16>,
}

pub async fn store(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Valid(input): Valid<OpenHostShellInput>,
) -> laravel::Result<Response> {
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

    let shell = input
        .shell
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);
    let cols = input.cols.unwrap_or(120);
    let rows = input.rows.unwrap_or(34);

    let stream_id = hub.issue_terminal_ticket(server.id, user.id, shell, cols, rows).await;

    Ok(Json(json!({
        "stream_id": stream_id,
        "ws_path": format!("/ws/terminals/{stream_id}"),
    }))
    .into_response())
}
