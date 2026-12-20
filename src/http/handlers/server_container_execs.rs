use laravel::prelude::*;
use serde::Deserialize;
use serde_json::json;

use crate::http::handlers::server_containers::parse_optional_json_body;
use crate::models::{Server, ServerPolicy, User};
use crate::services::AgentHub;

#[derive(Debug, Default, Deserialize)]
pub struct OpenContainerExecInput {
    #[serde(default)]
    pub shell: Option<String>,
    #[serde(default)]
    pub cmd: Option<Vec<String>>,
    #[serde(default)]
    pub user: Option<String>,
    #[serde(default)]
    pub cols: Option<u16>,
    #[serde(default)]
    pub rows: Option<u16>,
}

pub async fn store(
    Authenticated(auth_user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
    Params((_, container_id)): Params<(String, String)>,
    request: Request,
) -> laravel::Result<Response> {
    auth_user.authorize(ServerPolicy::update, &server).await?;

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

    let input: OpenContainerExecInput = parse_optional_json_body(&request)?;
    let cmd = input.cmd.filter(|c| !c.is_empty()).unwrap_or_else(|| {
        let shell = input
            .shell
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("/bin/sh");
        vec![shell.to_owned()]
    });

    let exec_user = input
        .user
        .as_deref()
        .map(str::trim)
        .filter(|u| !u.is_empty())
        .map(str::to_owned);

    let cols = input.cols.unwrap_or(120);
    let rows = input.rows.unwrap_or(34);

    let stream_id = hub
        .issue_container_exec_ticket(server.id, auth_user.id, container_id, exec_user, cmd, cols, rows)
        .await;

    Ok(Json(json!({
        "stream_id": stream_id,
        "ws_path": format!("/ws/terminals/{stream_id}"),
    }))
    .into_response())
}
