use app::models::{InventoryGroup, Server, ServerStatus, SshKey, User};
use app::services::AgentHub;
use laravel::testing::prelude::*;

#[laravel::test]
async fn ssh_key_private_material_is_encrypted_and_never_serialized(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let pem = "-----BEGIN OPENSSH PRIVATE KEY-----\nSUPER-SECRET-PRIVATE-KEY-BODY\n-----END OPENSSH PRIVATE KEY-----";
    let pub_key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestImportedKeyMaterial admin@homelab";

    app.post("/ssh-keys")
        .acting_as(&admin)
        .form([
            ("name", "homelab-root"),
            ("mode", "import"),
            ("private_key", pem),
            ("public_key", pub_key),
        ])
        .await
        .assert_redirect_to("/ssh-keys");

    let key = SshKey::first_where(SshKey::name.eq("homelab-root"))
        .await?
        .expect("ssh key should be saved");

    // Raw SQLite column stores ciphertext, not plaintext PEM.
    let stored_raw: String = laravel::db::table("ssh_keys")
        .filter(laravel::db::col("id").eq(key.id))
        .value("private_key_encrypted")
        .await?
        .expect("encrypted column present");
    assert!(!stored_raw.contains("SUPER-SECRET-PRIVATE-KEY-BODY"));

    // Decrypted model field holds plaintext when explicitly read in backend code.
    assert_eq!(key.private_key_encrypted.as_str(), pem);

    // Inertia response MUST NOT contain private key plaintext or ciphertext.
    let page = app.get("/ssh-keys").acting_as(&admin).await;
    page.assert_ok()
        .assert_see("homelab-root")
        .assert_dont_see("SUPER-SECRET-PRIVATE-KEY-BODY")
        .assert_dont_see(&stored_raw);

    app.delete(format!("/ssh-keys/{}", key.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/ssh-keys");
    app.assert_model_missing(&key).await;

    Ok(())
}

#[laravel::test]
async fn servers_crud_token_rotation_and_inventory_groups_work(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;

    // Create inventory group.
    app.post("/inventory-groups")
        .acting_as(&admin)
        .json(json!({
            "name": "docker-hosts",
            "description": "Primary Docker worker servers",
            "group_vars_json": { "ansible_python_interpreter": "/usr/bin/python3" },
            "server_ids": [],
        }))
        .await
        .assert_redirect_to("/inventory-groups");

    let group = InventoryGroup::first_where(InventoryGroup::name.eq("docker-hosts"))
        .await?
        .expect("inventory group created");

    // Invalid group slug rejected.
    app.post("/inventory-groups")
        .acting_as(&admin)
        .json(json!({ "name": "INVALID GROUP!" }))
        .await
        .assert_unprocessable()
        .assert_invalid(&["name"]);

    // Create server attached to group.
    let create_resp = app
        .post("/servers")
        .acting_as(&admin)
        .json(json!({
            "name": "pve-docker-01",
            "description": "Proxmox Docker node",
            "ip_address": "10.0.10.20",
            "ssh_port": 22,
            "ssh_user": "root",
            "inventory_group_ids": [group.id],
        }))
        .await;
    create_resp.assert_redirect_to("/servers");

    let server = Server::first_where(Server::name.eq("pve-docker-01"))
        .await?
        .expect("server created");
    assert_eq!(server.status, ServerStatus::Pending);
    assert!(server.token_prefix.starts_with("lst_"));
    assert_eq!(server.token_hash.len(), 64);

    // Register an active agent session, then rotate token -> session must disconnect immediately.
    let hub = app.resolve::<AgentHub>().await;
    let (_session_id, _rx, close_rx) = hub.register_session(server.id).await;
    assert!(hub.is_connected(server.id).await);

    let old_hash = server.token_hash.clone();
    app.post(format!("/servers/{}/token", server.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to(format!("/servers/{}", server.id));

    assert!(!hub.is_connected(server.id).await);
    assert!(
        close_rx.await.is_ok(),
        "previous agent session should receive close signal"
    );

    let rotated = Server::find_or_fail(server.id).await?;
    assert_ne!(rotated.token_hash, old_hash);

    // Partial PATCH update keeps untouched fields intact.
    app.patch(format!("/servers/{}", server.id))
        .acting_as(&admin)
        .json(json!({ "description": "Updated description" }))
        .await
        .assert_redirect_to(format!("/servers/{}", server.id));

    let updated = Server::find_or_fail(server.id).await?;
    assert_eq!(updated.name, "pve-docker-01");
    assert_eq!(updated.description.as_deref(), Some("Updated description"));
    assert_eq!(updated.ip_address.as_deref(), Some("10.0.10.20"));

    // Delete server.
    app.delete(format!("/servers/{}", server.id))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/servers");
    app.assert_model_missing(&server).await;

    Ok(())
}
