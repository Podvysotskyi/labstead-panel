use std::sync::Arc;
use std::time::Duration;

use app::console::stale_servers;
use app::events::ServerStatusChanged;
use app::models::{Server, ServerStatus, User};
use app::protocol::host::HostCommand;
use app::protocol::{
    ControlMessage, ERROR_CODE_RPC_TIMEOUT, ERROR_CODE_SERVER_DISCONNECTED, ERROR_CODE_SERVER_OFFLINE, RpcCommand,
    RpcResult,
};
use app::services::AgentHub;
use laravel::broadcast;
use laravel::testing::prelude::*;

#[laravel::test]
async fn agent_ws_rejects_missing_or_invalid_bearer_tokens(app: Application) -> laravel::Result<()> {
    let _server = Server::factory().create().await?;

    app.get("/ws/agent").await.assert_unauthorized();

    app.get("/ws/agent")
        .header("Authorization", "Bearer lst_invalid_token_value")
        .await
        .assert_unauthorized();

    Ok(())
}

#[laravel::test]
async fn agent_hub_handles_offline_timeout_correlation_and_disconnect(app: Application) -> laravel::Result<()> {
    let server = Server::factory().create().await?;
    let hub: Arc<AgentHub> = app.resolve::<AgentHub>().await.into();

    // 1. Offline server fails fast with server_offline.
    let offline_res = hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::ListSystemdUnits),
            Duration::from_secs(2),
        )
        .await;
    assert!(matches!(
        offline_res,
        RpcResult::Err { ref code, .. } if code == ERROR_CODE_SERVER_OFFLINE
    ));

    // 2. Connected server correlates request/response cleanly.
    let (_session_id, mut rx, _close_rx) = hub.register_session(server.id).await;
    let hub_clone = hub.clone();
    let responder = tokio::spawn(async move {
        if let Some(ControlMessage::RpcRequest { request_id, .. }) = rx.recv().await {
            hub_clone
                .resolve_rpc(&request_id, RpcResult::ok(json!({ "ok": true })))
                .await;
        }
        rx
    });

    let ok_res = hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::ListSystemdUnits),
            Duration::from_secs(2),
        )
        .await;
    assert_eq!(ok_res, RpcResult::ok(json!({ "ok": true })));

    let _rx = responder.await.expect("responder task finished");

    // 3. Unanswered RPC times out cleanly.
    let timeout_res = hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::ListSystemdUnits),
            Duration::from_millis(50),
        )
        .await;
    assert!(matches!(
        timeout_res,
        RpcResult::Err { ref code, .. } if code == ERROR_CODE_RPC_TIMEOUT
    ));

    // 4. Disconnecting mid-RPC fails pending callers with server_disconnected.
    let hub_for_dc = hub.clone();
    let server_id = server.id;
    let dc_task = tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(25)).await;
        hub_for_dc.disconnect(server_id).await;
    });

    let dc_res = hub
        .call(
            server.id,
            RpcCommand::Host(HostCommand::ListSystemdUnits),
            Duration::from_secs(5),
        )
        .await;
    dc_task.await.expect("disconnect task finished");
    assert!(matches!(
        dc_res,
        RpcResult::Err { ref code, .. } if code == ERROR_CODE_SERVER_DISCONNECTED
    ));

    Ok(())
}

#[laravel::test]
async fn terminal_tickets_are_single_use_and_expire(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let other_user = User::factory().create().await?;
    let server = Server::factory().online().create().await?;
    let hub: Arc<AgentHub> = app.resolve::<AgentHub>().await.into();

    let stream_id = hub
        .issue_terminal_ticket(server.id, admin.id, Some("/bin/bash".into()), 120, 34)
        .await;

    // Wrong user cannot redeem ticket (and ticket is consumed/rejected).
    assert!(hub.redeem_terminal_ticket(&stream_id, other_user.id).await.is_none());

    // Valid ticket redeems once and cannot be reused.
    let stream_id_2 = hub.issue_terminal_ticket(server.id, admin.id, None, 100, 30).await;
    let ticket = hub
        .redeem_terminal_ticket(&stream_id_2, admin.id)
        .await
        .expect("ticket should redeem once");
    assert_eq!(ticket.server_id, server.id);
    assert!(hub.redeem_terminal_ticket(&stream_id_2, admin.id).await.is_none());

    // Expired ticket (> 30s) is rejected.
    let expiring_id = hub.issue_terminal_ticket(server.id, admin.id, None, 100, 30).await;
    app.travel(35.seconds());
    assert!(hub.redeem_terminal_ticket(&expiring_id, admin.id).await.is_none());

    Ok(())
}

#[laravel::test]
async fn host_control_routes_validate_systemd_units_and_reboot_confirmation(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let server = Server::factory().create().await?;

    // Reject shell metacharacters in systemd unit name.
    app.post(format!("/servers/{}/systemd/docker.service;rm/actions", server.id))
        .acting_as(&admin)
        .json(json!({ "op": "restart" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["unit"]);

    // Reject reboot without explicit confirmation.
    app.post(format!("/servers/{}/reboots", server.id))
        .acting_as(&admin)
        .json(json!({ "confirm": false }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["confirm"]);

    // Offline server returns 503 for shell ticket minting.
    app.post(format!("/servers/{}/shells", server.id))
        .acting_as(&admin)
        .json(json!({ "cols": 120, "rows": 34 }))
        .await
        .assert_status(503);

    Ok(())
}

#[laravel::test]
async fn stale_server_watchdog_marks_silent_servers_offline_and_broadcasts(app: Application) -> laravel::Result<()> {
    let broadcasts = broadcast::fake();
    let server = Server::factory().online().create().await?;

    // Fresh server stays online.
    assert_eq!(stale_servers::mark_stale_servers_offline().await?, 0);

    // After 35s (> 3 * 10s heartbeat), watchdog marks server offline and broadcasts to private-fleet.
    app.travel(35.seconds());
    assert_eq!(stale_servers::mark_stale_servers_offline().await?, 1);

    let reloaded = Server::find_or_fail(server.id).await?;
    assert_eq!(reloaded.status, ServerStatus::Offline);

    broadcasts.assert_broadcasted_where::<ServerStatusChanged>(|event| {
        event.channels == ["private-fleet"] && event.payload["status"] == "offline"
    });

    Ok(())
}
