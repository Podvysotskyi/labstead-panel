use std::collections::BTreeMap;
use std::sync::Arc;

use app::models::{DockerNetwork, Server, User};
use app::protocol::docker::{
    ContainerAction, ContainerInfo, ContainerTopResult, DockerCommand, NetworkInfo, PruneResult, SystemDfInfo,
};
use app::protocol::{ControlMessage, ERROR_CODE_CONFLICT, ERROR_CODE_SERVER_OFFLINE, RpcCommand, RpcResult};
use app::services::{AgentHub, TerminalTicketKind};
use laravel::testing::prelude::*;

#[laravel::test]
async fn docker_explorer_routes_require_authentication_and_handle_offline_servers(
    app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let server = Server::factory().create().await?;

    // Guests are redirected to login.
    app.get("/containers").await.assert_redirect_to("/login");
    app.get(format!("/servers/{}/containers", server.id))
        .await
        .assert_redirect_to("/login");
    app.get(format!("/servers/{}/networks", server.id))
        .await
        .assert_redirect_to("/login");

    // Authenticated requests against an offline server fail fast with 503 + server_offline.
    let res = app
        .get(format!("/servers/{}/containers", server.id))
        .acting_as(&admin)
        .await;
    res.assert_status(503);
    res.assert_json_path("code", ERROR_CODE_SERVER_OFFLINE);

    let exec_res = app
        .post(format!("/servers/{}/containers/abc123/execs", server.id))
        .acting_as(&admin)
        .json(json!({ "shell": "/bin/sh" }))
        .await;
    exec_res.assert_status(503);
    exec_res.assert_json_path("code", ERROR_CODE_SERVER_OFFLINE);

    Ok(())
}

#[laravel::test]
async fn docker_containers_actions_bulk_protection_and_recreate_work_with_agent(
    app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let server = Server::factory().online().create().await?;
    let hub: Arc<AgentHub> = app.resolve::<AgentHub>().await.into();
    let (_session_id, mut rx, _close_rx) = hub.register_session(server.id).await;

    let hub_clone = hub.clone();
    let agent_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if let ControlMessage::RpcRequest { request_id, command } = msg {
                let result = match *command {
                    RpcCommand::Docker(DockerCommand::ListContainers { .. }) => {
                        let mut cp_labels = BTreeMap::new();
                        cp_labels.insert("labstead.managed".into(), "true".into());
                        cp_labels.insert("labstead.resource.type".into(), "control_plane".into());

                        RpcResult::ok(vec![
                            ContainerInfo {
                                id: "cp-web-1".into(),
                                names: vec!["labstead-web".into()],
                                image: "ghcr.io/serg/labstead:latest".into(),
                                state: "running".into(),
                                status: "Up 2 hours".into(),
                                created: 1_700_000_000,
                                ports: vec!["8000/tcp".into()],
                                labels: cp_labels,
                                managed_by_paas: true,
                                resource_type: Some("control_plane".into()),
                                compose_project: None,
                                compose_service: None,
                            },
                            ContainerInfo {
                                id: "ext-nginx-1".into(),
                                names: vec!["external-nginx".into()],
                                image: "nginx:alpine".into(),
                                state: "running".into(),
                                status: "Up 1 hour".into(),
                                created: 1_700_000_100,
                                ports: vec!["8080:80/tcp".into()],
                                labels: BTreeMap::new(),
                                managed_by_paas: false,
                                resource_type: None,
                                compose_project: Some("edge".into()),
                                compose_service: Some("nginx".into()),
                            },
                        ])
                    }
                    RpcCommand::Docker(DockerCommand::ContainerAction { container_id, op }) => {
                        if container_id == "cp-web-1"
                            && matches!(
                                op,
                                ContainerAction::Stop | ContainerAction::Kill | ContainerAction::Remove { .. }
                            )
                        {
                            RpcResult::err(
                                ERROR_CODE_CONFLICT,
                                "Control Plane containers are protected from Stop, Kill, Recreate, and Remove (ADR-0007).",
                            )
                        } else {
                            RpcResult::ok(json!({ "container_id": container_id, "ok": true }))
                        }
                    }
                    RpcCommand::Docker(DockerCommand::UpdateContainer { container_id, .. }) => {
                        RpcResult::ok(json!({ "container_id": container_id, "updated": true }))
                    }
                    RpcCommand::Docker(DockerCommand::RecreateContainer { container_id, .. }) => {
                        RpcResult::ok(json!({ "id": "new-recreated-1", "name": container_id, "recreated": true }))
                    }
                    RpcCommand::Docker(DockerCommand::ContainerTop { .. }) => RpcResult::ok(ContainerTopResult {
                        titles: vec!["PID".into(), "CMD".into()],
                        processes: vec![vec!["1".into(), "nginx -g daemon off;".into()]],
                    }),
                    _ => RpcResult::ok(json!({ "ok": true })),
                };
                hub_clone.resolve_rpc(&request_id, result).await;
            }
        }
    });

    // Fleet page renders live containers.
    app.get("/containers").acting_as(&admin).await.assert_ok();

    // Per-server list returns both containers.
    let list_res = app
        .get(format!("/servers/{}/containers", server.id))
        .acting_as(&admin)
        .await;
    list_res.assert_ok();
    list_res.assert_json_path("containers.0.id", "cp-web-1");
    list_res.assert_json_path("containers.1.compose_project", "edge");

    // Protected control-plane container rejects Stop with 409 Conflict.
    let stop_cp = app
        .post(format!("/servers/{}/containers/cp-web-1/actions", server.id))
        .acting_as(&admin)
        .json(json!({ "op": "stop" }))
        .await;
    stop_cp.assert_status(409);

    // Bulk action skips protected control-plane container and succeeds on external container.
    let bulk_res = app
        .post(format!("/servers/{}/containers/bulk-actions", server.id))
        .acting_as(&admin)
        .json(json!({
            "container_ids": ["cp-web-1", "ext-nginx-1"],
            "op": "stop"
        }))
        .await;
    bulk_res.assert_ok();
    bulk_res.assert_json_path("succeeded.0", "ext-nginx-1");
    bulk_res.assert_json_path("skipped_protected.0", "cp-web-1");

    // Live docker update, recreate, and top succeed.
    app.patch(format!("/servers/{}/containers/ext-nginx-1", server.id))
        .acting_as(&admin)
        .json(json!({ "restart_policy": "always" }))
        .await
        .assert_ok();

    app.post(format!("/servers/{}/containers/ext-nginx-1/recreates", server.id))
        .acting_as(&admin)
        .json(json!({ "pull_image": true }))
        .await
        .assert_ok();

    let top_res = app
        .get(format!("/servers/{}/containers/ext-nginx-1/top", server.id))
        .acting_as(&admin)
        .await;
    top_res.assert_ok();
    top_res.assert_json_path("top.titles.0", "PID");

    hub.disconnect(server.id).await;
    let _ = agent_task.await;
    Ok(())
}

#[laravel::test]
async fn docker_networks_persist_in_sqlite_enforce_uniqueness_and_protect_system_networks(
    app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let server = Server::factory().online().create().await?;
    let hub: Arc<AgentHub> = app.resolve::<AgentHub>().await.into();
    let (_session_id, mut rx, _close_rx) = hub.register_session(server.id).await;

    let hub_clone = hub.clone();
    let agent_task = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if let ControlMessage::RpcRequest { request_id, command } = msg {
                let result = match *command {
                    RpcCommand::Docker(DockerCommand::CreateNetwork { ref name, .. }) => RpcResult::ok(NetworkInfo {
                        id: format!("net-{name}"),
                        name: name.clone(),
                        driver: "bridge".into(),
                        scope: "local".into(),
                        subnet: Some("172.30.0.0/24".into()),
                        gateway: Some("172.30.0.1".into()),
                        internal: true,
                        attachable: true,
                        managed_by_paas: true,
                        system_network: false,
                        containers: vec![],
                    }),
                    RpcCommand::Docker(DockerCommand::InspectNetwork { ref network_id }) => {
                        RpcResult::ok(NetworkInfo {
                            id: network_id.clone(),
                            name: "homelab-internal".into(),
                            driver: "bridge".into(),
                            scope: "local".into(),
                            subnet: Some("172.30.0.0/24".into()),
                            gateway: Some("172.30.0.1".into()),
                            internal: true,
                            attachable: true,
                            managed_by_paas: true,
                            system_network: false,
                            containers: vec![],
                        })
                    }
                    RpcCommand::Docker(DockerCommand::RemoveNetwork { ref network_id }) => {
                        RpcResult::ok(json!({ "network_id": network_id, "removed": true }))
                    }
                    _ => RpcResult::ok(json!({ "ok": true })),
                };
                hub_clone.resolve_rpc(&request_id, result).await;
            }
        }
    });

    // Reserved network names cannot be created or removed.
    app.post(format!("/servers/{}/networks", server.id))
        .acting_as(&admin)
        .json(json!({ "name": "paas-proxy", "driver": "bridge" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["name"]);

    app.delete(format!("/servers/{}/networks/paas-proxy", server.id))
        .acting_as(&admin)
        .await
        .assert_status(409);

    app.delete(format!("/servers/{}/networks/bridge", server.id))
        .acting_as(&admin)
        .await
        .assert_status(409);

    // Creating a valid custom network persists in docker_networks.
    app.post(format!("/servers/{}/networks", server.id))
        .acting_as(&admin)
        .json(json!({
            "name": "homelab-internal",
            "driver": "bridge",
            "subnet": "172.30.0.0/24",
            "gateway": "172.30.0.1",
            "is_internal": true,
            "is_attachable": true
        }))
        .await
        .assert_created();

    let exists = DockerNetwork::query()
        .filter(DockerNetwork::server_id.eq(server.id))
        .filter(DockerNetwork::name.eq("homelab-internal"))
        .exists()
        .await?;
    assert!(exists);

    // Duplicate network name on same server is rejected with 422.
    app.post(format!("/servers/{}/networks", server.id))
        .acting_as(&admin)
        .json(json!({ "name": "homelab-internal", "driver": "bridge" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["name"]);

    // Removing the network deletes the SQLite row cleanly.
    app.delete(format!("/servers/{}/networks/net-homelab-internal", server.id))
        .acting_as(&admin)
        .await
        .assert_ok();

    let still_exists = DockerNetwork::query()
        .filter(DockerNetwork::server_id.eq(server.id))
        .filter(DockerNetwork::name.eq("homelab-internal"))
        .exists()
        .await?;
    assert!(!still_exists);

    hub.disconnect(server.id).await;
    let _ = agent_task.await;
    Ok(())
}

#[laravel::test]
async fn container_exec_tickets_reverb_streams_and_system_prune_work(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let server = Server::factory().online().create().await?;
    let hub: Arc<AgentHub> = app.resolve::<AgentHub>().await.into();
    let (_session_id, mut rx, _close_rx) = hub.register_session(server.id).await;

    let hub_clone = hub.clone();
    let agent_task = tokio::spawn(async move {
        let mut saw_stream_close = false;
        while let Some(msg) = rx.recv().await {
            match msg {
                ControlMessage::RpcRequest { request_id, command } => {
                    let result = match *command {
                        RpcCommand::Docker(DockerCommand::StreamContainerLogs { .. }) => {
                            RpcResult::ok(json!({ "started": true }))
                        }
                        RpcCommand::Docker(DockerCommand::SystemDf) => RpcResult::ok(SystemDfInfo {
                            containers_count: 3,
                            containers_size_bytes: 120_000,
                            containers_reclaimable_bytes: 40_000,
                            images_count: 5,
                            images_size_bytes: 900_000,
                            images_reclaimable_bytes: 200_000,
                            volumes_count: 2,
                            volumes_size_bytes: 50_000,
                            volumes_reclaimable_bytes: 0,
                            build_cache_size_bytes: 10_000,
                            build_cache_reclaimable_bytes: 10_000,
                        }),
                        RpcCommand::Docker(DockerCommand::Prune { .. }) => RpcResult::ok(PruneResult {
                            containers_deleted: 1,
                            images_deleted: 2,
                            volumes_deleted: 0,
                            networks_deleted: 1,
                            space_reclaimed_bytes: 240_000,
                        }),
                        _ => RpcResult::ok(json!({ "ok": true })),
                    };
                    hub_clone.resolve_rpc(&request_id, result).await;
                }
                ControlMessage::StreamClose { .. } => {
                    saw_stream_close = true;
                }
                _ => {}
            }
        }
        saw_stream_close
    });

    // 1. ContainerExec ticket is single-use and carries ContainerExec payload.
    let exec_res = app
        .post(format!("/servers/{}/containers/c-123/execs", server.id))
        .acting_as(&admin)
        .json(json!({ "shell": "/bin/bash", "user": "root", "cols": 100, "rows": 32 }))
        .await;
    exec_res.assert_ok();
    let exec_json: serde_json::Value = exec_res.json();
    let stream_id = exec_json["stream_id"].as_str().expect("stream_id returned").to_owned();

    let ticket = hub
        .redeem_terminal_ticket(&stream_id, admin.id)
        .await
        .expect("container exec ticket should redeem once");
    assert!(matches!(
        ticket.kind,
        TerminalTicketKind::ContainerExec {
            ref container_id,
            ref user,
            ref cmd,
        } if container_id == "c-123" && user.as_deref() == Some("root") && cmd == &vec!["/bin/bash".to_owned()]
    ));
    assert!(hub.redeem_terminal_ticket(&stream_id, admin.id).await.is_none());

    // 2. Log stream returns Reverb channel and DELETE cancels it cleanly.
    let log_res = app
        .post(format!("/servers/{}/containers/c-123/log-streams", server.id))
        .acting_as(&admin)
        .json(json!({ "tail": 100, "follow": true }))
        .await;
    log_res.assert_ok();
    let log_json: serde_json::Value = log_res.json();
    let log_stream_id = log_json["stream_id"].as_str().expect("log stream_id").to_owned();
    assert_eq!(
        log_json["channel"].as_str(),
        Some(format!("servers.{}.streams.{log_stream_id}", server.id).as_str())
    );

    app.delete(format!("/servers/{}/streams/{log_stream_id}", server.id))
        .acting_as(&admin)
        .await
        .assert_ok();

    // 3. SystemDf & Prune endpoints work cleanly.
    let df_res = app
        .get(format!("/servers/{}/docker-prunes", server.id))
        .acting_as(&admin)
        .await;
    df_res.assert_ok();
    df_res.assert_json_path("df.images_count", 5);

    let prune_res = app
        .post(format!("/servers/{}/docker-prunes", server.id))
        .acting_as(&admin)
        .json(json!({ "containers": true, "images": true, "volumes": false, "networks": true }))
        .await;
    prune_res.assert_ok();
    prune_res.assert_json_path("result.space_reclaimed_bytes", 240_000);

    hub.disconnect(server.id).await;
    let saw_close = agent_task.await.expect("agent task finished");
    assert!(saw_close, "expected StreamClose frame to be forwarded to agent");

    Ok(())
}
