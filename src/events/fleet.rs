use crate::protocol::telemetry::HostMetrics;
use laravel::event::Event;
use laravel::str::Uuid;

use crate::models::ServerStatus;

#[derive(Event)]
#[event(broadcast(private = "fleet", immediately))]
pub struct ServerStatusChanged {
    pub server_id: Uuid,
    pub status: ServerStatus,
    pub hostname: Option<String>,
    pub agent_version: Option<String>,
    pub os_name: Option<String>,
    pub arch: Option<String>,
    pub cpu_cores: Option<i32>,
    pub total_memory_bytes: Option<i64>,
    pub docker_version: Option<String>,
    pub last_seen_at: Option<String>,
}

#[derive(Event)]
#[event(broadcast(private = "fleet", immediately))]
pub struct ServerMetricsUpdated {
    pub server_id: Uuid,
    pub last_seen_at: String,
    pub metrics: HostMetrics,
}
