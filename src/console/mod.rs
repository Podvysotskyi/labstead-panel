mod inspire;
pub mod stale_servers;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule
        .call(sweep_stale_servers)
        .every_thirty_seconds()
        .name("stale-servers-watchdog")
        .without_overlapping();
}

async fn sweep_stale_servers() -> laravel::Result<()> {
    let marked = stale_servers::mark_stale_servers_offline().await?;
    if marked > 0 {
        tracing::info!(marked, "marked stale servers offline");
    }

    Ok(())
}
