use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::prelude::*;

use crate::http::handlers::{
    account, account_passwords, containers, dashboard, inventory_groups, oauth_provider_settings, prototype,
    server_container_actions, server_container_bulk_actions, server_container_execs, server_container_logs,
    server_container_recreates, server_container_stats, server_container_top, server_containers, server_docker_prunes,
    server_images, server_network_connections, server_networks, server_reboots, server_shells, server_streams,
    server_systemd_actions, server_systemd_units, server_tokens, server_volumes, servers, sessions, settings, setup,
    social_auth, ssh_keys, terminal_ws, user_social_accounts,
};
use crate::http::middleware::ensure_setup_complete;

pub fn routes(route: &mut Router) {
    // First-run setup (locks automatically once 1 admin user exists)
    route.get("/setup", setup::create);
    route.post("/setup", setup::store);

    // Guest login routes
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", sessions::create);
        route.post("/login", sessions::store);
    });

    // OAuth redirect & callback (serves both guest sign-in and authenticated account linking)
    route.get("/auth/{provider}/redirect", social_auth::redirect);
    route.get("/auth/{provider}/callback", social_auth::callback);

    // Authenticated admin routes (redirecting to /setup when no admin exists yet)
    route.middleware((ensure_setup_complete, Authenticate)).group(|route| {
        route.delete("/logout", sessions::destroy);

        // Command Center
        route.get("/", dashboard::index);

        // Servers & Host Control
        route.get("/servers", servers::index);
        route.post("/servers", servers::store);
        route.get("/servers/{server}", servers::show);
        route.patch("/servers/{server}", servers::update);
        route.delete("/servers/{server}", servers::destroy);

        route.post("/servers/{server}/token", server_tokens::store);
        route.post("/servers/{server}/reboots", server_reboots::store);
        route.get("/servers/{server}/systemd", server_systemd_units::index);
        route.post(
            "/servers/{server}/systemd/{unit}/actions",
            server_systemd_actions::store,
        );
        route.post("/servers/{server}/shells", server_shells::store);
        route.delete("/servers/{server}/streams/{stream_id}", server_streams::destroy);

        // Fleet & Per-Server Portainer Docker Explorer
        route.get("/containers", containers::index);

        route.get("/servers/{server}/containers", server_containers::index);
        route.post("/servers/{server}/containers", server_containers::store);
        route.post(
            "/servers/{server}/containers/bulk-actions",
            server_container_bulk_actions::store,
        );
        route.get("/servers/{server}/containers/{container}", server_containers::show);
        route.patch("/servers/{server}/containers/{container}", server_containers::update);
        route.post(
            "/servers/{server}/containers/{container}/actions",
            server_container_actions::store,
        );
        route.post(
            "/servers/{server}/containers/{container}/recreates",
            server_container_recreates::store,
        );
        route.get(
            "/servers/{server}/containers/{container}/top",
            server_container_top::index,
        );
        route.post(
            "/servers/{server}/containers/{container}/stat-streams",
            server_container_stats::store,
        );
        route.post(
            "/servers/{server}/containers/{container}/log-streams",
            server_container_logs::store,
        );
        route.post(
            "/servers/{server}/containers/{container}/execs",
            server_container_execs::store,
        );

        route.get("/servers/{server}/images", server_images::index);
        route.post("/servers/{server}/images", server_images::store);
        route.delete("/servers/{server}/images/{image}", server_images::destroy);

        route.get("/servers/{server}/volumes", server_volumes::index);
        route.post("/servers/{server}/volumes", server_volumes::store);
        route.delete("/servers/{server}/volumes/{volume}", server_volumes::destroy);

        route.get("/servers/{server}/networks", server_networks::index);
        route.post("/servers/{server}/networks", server_networks::store);
        route.delete("/servers/{server}/networks/{network}", server_networks::destroy);
        route.post(
            "/servers/{server}/networks/{network}/connections",
            server_network_connections::store,
        );
        route.delete(
            "/servers/{server}/networks/{network}/connections",
            server_network_connections::destroy,
        );

        route.get("/servers/{server}/docker-prunes", server_docker_prunes::index);
        route.post("/servers/{server}/docker-prunes", server_docker_prunes::store);

        // Interactive Terminal WebSocket (requires session + single-use stream ticket)
        route.get("/ws/terminals/{stream_id}", terminal_ws::connect);

        // Inventory Groups
        route.get("/inventory-groups", inventory_groups::index);
        route.post("/inventory-groups", inventory_groups::store);
        route.patch("/inventory-groups/{inventory_group}", inventory_groups::update);
        route.delete("/inventory-groups/{inventory_group}", inventory_groups::destroy);

        // SSH Keys
        route.get("/ssh-keys", ssh_keys::index);
        route.post("/ssh-keys", ssh_keys::store);
        route.delete("/ssh-keys/{ssh_key}", ssh_keys::destroy);

        // Account Settings
        route.get("/account", account::show);
        route.patch("/account", account::update);
        route.patch("/account/password", account_passwords::update);
        route.delete("/account/social-accounts/{provider}", user_social_accounts::destroy);

        // Service Settings & OAuth Providers
        route.get("/settings", settings::index);
        route.patch("/settings", settings::update);
        route.patch("/settings/oauth/{provider}", oauth_provider_settings::update);

        // Future Phase 4–7 hubs (prototype views protected by auth)
        route.get("/apps", prototype::apps_index);
        route.get("/apps/{app}", prototype::apps_show);
        route.get("/sites", prototype::sites_index);
        route.get("/sites/{site}", prototype::sites_show);
        route.get("/registries", prototype::registries_index);
        route.get("/playbooks", prototype::playbooks_index);
        route.get("/github", prototype::github_index);
        route.get("/cloudflare", prototype::cloudflare_index);
    });

    route.fallback(async || laravel::abort(404));
}
