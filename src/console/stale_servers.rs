use laravel::model::update;
use laravel::prelude::*;

use crate::events::ServerStatusChanged;
use crate::models::{Server, ServerStatus};
use crate::services::agent_hub::DEFAULT_HEARTBEAT_INTERVAL_SECS;

/// Marks any online server whose `last_seen_at` exceeds `3 * heartbeat_interval_secs` as offline.
pub async fn mark_stale_servers_offline() -> laravel::Result<usize> {
    let stale_after = (DEFAULT_HEARTBEAT_INTERVAL_SECS as i64 * 3).seconds();
    let cutoff = laravel::now() - stale_after;

    let stale_servers = Server::query()
        .filter(Server::status.eq(ServerStatus::Online) & Server::last_seen_at.lt(cutoff))
        .get()
        .await?;

    let mut count = 0usize;
    for mut server in stale_servers {
        update!(server {
            status: ServerStatus::Offline,
        })
        .await?;

        let _ = (ServerStatusChanged {
            server_id: server.id,
            status: ServerStatus::Offline,
            hostname: server.hostname.clone(),
            agent_version: server.agent_version.clone(),
            os_name: server.os_name.clone(),
            arch: server.arch.clone(),
            cpu_cores: server.cpu_cores,
            total_memory_bytes: server.total_memory_bytes,
            docker_version: server.docker_version.clone(),
            last_seen_at: server.last_seen_at.map(|ts| ts.to_string()),
        })
        .dispatch()
        .await;

        count += 1;
    }

    Ok(count)
}

/// Resets any servers left `online` from a prior control-plane process to `offline` on boot.
pub async fn reset_online_servers_on_boot() -> laravel::Result<u64> {
    let updated = Server::query()
        .filter(Server::status.eq(ServerStatus::Online))
        .update()
        .status(ServerStatus::Offline)
        .await?;

    Ok(updated)
}
