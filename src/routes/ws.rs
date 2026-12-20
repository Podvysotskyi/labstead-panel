use laravel::prelude::*;

use crate::http::handlers::agent_ws;

pub fn routes(route: &mut Router) {
    route.get("/ws/agent", agent_ws::connect);
}
