use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{Server, ServerPolicy, ServerStatus, ServerSummary, User};

#[derive(Clone, Debug, Serialize)]
pub struct FleetOverviewMetrics {
    pub total_servers: usize,
    pub online_servers: usize,
    pub offline_servers: usize,
    pub pending_servers: usize,
    pub total_containers: u32,
    pub running_containers: u32,
    pub avg_cpu_percent: f32,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
}

#[laravel::auth::page(home)]
pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(ServerPolicy::view_any, ()).await?;

    let servers = Server::query()
        .with(Server::inventory_groups)
        .order_by(Server::name.asc())
        .get()
        .await?;

    let server_summaries: Vec<ServerSummary> = servers
        .iter()
        .map(|server| {
            let group_ids = server.inventory_groups.iter().map(|g| g.id).collect();
            let group_names = server.inventory_groups.iter().map(|g| g.name.clone()).collect();
            server.summary(group_ids, group_names)
        })
        .collect();

    let mut online_servers = 0usize;
    let mut offline_servers = 0usize;
    let mut pending_servers = 0usize;
    let mut total_containers = 0u32;
    let mut running_containers = 0u32;
    let mut cpu_sum = 0.0f32;
    let mut cpu_samples = 0u32;
    let mut memory_used_bytes = 0u64;
    let mut memory_total_bytes = 0u64;

    for server in &server_summaries {
        match server.status {
            ServerStatus::Online => online_servers += 1,
            ServerStatus::Pending => pending_servers += 1,
            ServerStatus::Offline | ServerStatus::Error => offline_servers += 1,
        }

        if let Some(metrics) = &server.latest_metrics {
            total_containers += metrics.containers.total;
            running_containers += metrics.containers.running;
            if server.status == ServerStatus::Online {
                cpu_sum += metrics.cpu_usage_percent;
                cpu_samples += 1;
                memory_used_bytes += metrics.memory_used_bytes;
                memory_total_bytes += metrics.memory_total_bytes;
            }
        }
    }

    let overview = FleetOverviewMetrics {
        total_servers: server_summaries.len(),
        online_servers,
        offline_servers,
        pending_servers,
        total_containers,
        running_containers,
        avg_cpu_percent: if cpu_samples > 0 {
            (cpu_sum / cpu_samples as f32 * 10.0).round() / 10.0
        } else {
            0.0
        },
        memory_used_bytes,
        memory_total_bytes,
    };

    Ok(inertia::render(
        "Dashboard",
        props! {
            servers => server_summaries,
            overview,
        },
    ))
}
