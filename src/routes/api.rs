use laravel::prelude::*;
use serde_json::json;

pub fn routes(route: &mut Router) {
    route.get("/version", async || {
        Json(json!({
            "laravel": laravel::VERSION,
            "agent_protocol": crate::protocol::PROTOCOL_VERSION,
        }))
    });
}
