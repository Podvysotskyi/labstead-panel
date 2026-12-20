use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, invalid};
use serde::Serialize;

use crate::models::{
    AppSetting, InventoryGroup, InventoryGroupSummary, Server, ServerPolicy, ServerStatus, ServerSummary, SshKey,
    SshKeySummary, User,
};
use crate::services::AgentHub;

pub const FLASH_ENROLLMENT_TOKEN: &str = "enrollment_token";
pub const FLASH_ENROLLMENT_SERVER_ID: &str = "enrollment_server_id";

#[derive(Clone, Debug, Serialize)]
pub struct EnrollmentSecretFlash {
    pub server_id: String,
    pub token: String,
}

#[laravel::input]
#[validate(authorize(ServerPolicy::create))]
pub struct StoreServer {
    #[validate(required, max_length(120), unique(Server::name))]
    pub name: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[validate(max_length(255))]
    pub ip_address: Option<String>,
    #[validate(min_value(1), max_value(65535))]
    pub ssh_port: Option<i32>,
    #[validate(max_length(64))]
    pub ssh_user: Option<String>,
    pub ssh_key_id: Option<Uuid>,
    #[serde(default)]
    pub traefik_enabled: Option<bool>,
    #[serde(default)]
    pub inventory_group_ids: Vec<Uuid>,
}

#[laravel::input]
#[validate(authorize(ServerPolicy::update, route))]
pub struct UpdateServer {
    #[validate(max_length(120))]
    pub name: Sometimes<String>,
    #[validate(max_length(500))]
    pub description: Sometimes<Option<String>>,
    #[validate(max_length(255))]
    pub ip_address: Sometimes<Option<String>>,
    #[validate(min_value(1), max_value(65535))]
    pub ssh_port: Sometimes<i32>,
    #[validate(max_length(64))]
    pub ssh_user: Sometimes<String>,
    pub ssh_key_id: Sometimes<Option<Uuid>>,
    pub traefik_enabled: Sometimes<bool>,
    pub host_vars_json: Sometimes<serde_json::Value>,
    pub inventory_group_ids: Sometimes<Vec<Uuid>>,
}

pub async fn index(Authenticated(user): Authenticated<User>, session: Session) -> laravel::Result<Page> {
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

    let groups = InventoryGroup::query()
        .with(InventoryGroup::servers)
        .order_by(InventoryGroup::name.asc())
        .get()
        .await?;
    let inventory_groups: Vec<InventoryGroupSummary> = groups
        .iter()
        .map(|g| {
            let server_ids = g.servers.iter().map(|s| s.id).collect();
            let server_names = g.servers.iter().map(|s| s.name.clone()).collect();
            g.summary(server_ids, server_names)
        })
        .collect();

    let ssh_keys: Vec<SshKeySummary> = SshKey::query()
        .order_by(SshKey::name.asc())
        .get()
        .await?
        .iter()
        .map(|key| {
            let count = servers.iter().filter(|s| s.ssh_key_id == Some(key.id)).count();
            key.summary(count)
        })
        .collect();

    let public_url = AppSetting::public_url().await?;
    let enrollment = read_enrollment_flash(&session);

    Ok(inertia::render(
        "Servers/Index",
        props! {
            servers => server_summaries,
            inventory_groups,
            ssh_keys,
            public_url,
            enrollment,
        },
    ))
}

pub async fn store(Valid(input): Valid<StoreServer>) -> laravel::Result<Redirect> {
    let (raw_token, token_hash, token_prefix) = Server::generate_token();

    let server = db::transaction(async |_| {
        let server = create!(Server {
            name: input.name.trim(),
            description: input.description.as_deref().map(str::trim).map(str::to_owned),
            hostname: None::<String>,
            ip_address: input.ip_address.as_deref().map(str::trim).map(str::to_owned),
            ssh_port: input.ssh_port.unwrap_or(22),
            ssh_user: input
                .ssh_user
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("root")
                .to_owned(),
            ssh_key_id: input.ssh_key_id,
            token_hash: &token_hash,
            token_prefix: &token_prefix,
            status: ServerStatus::Pending,
            agent_version: None::<String>,
            os_name: None::<String>,
            kernel_version: None::<String>,
            arch: None::<String>,
            cpu_cores: None::<i32>,
            total_memory_bytes: None::<i64>,
            docker_version: None::<String>,
            last_seen_at: None::<laravel::time::Timestamp>,
            latest_metrics_json: None::<serde_json::Value>,
            traefik_enabled: input.traefik_enabled.unwrap_or(true),
            traefik_config_json: None::<serde_json::Value>,
        })
        .await?;

        if !input.inventory_group_ids.is_empty() {
            server.inventory_groups().sync(&input.inventory_group_ids).await?;
        }

        Ok(server)
    })
    .await?;

    Ok(redirect!(index)
        .with(FLASH_ENROLLMENT_TOKEN, raw_token)
        .with(FLASH_ENROLLMENT_SERVER_ID, server.id.to_string())
        .with(
            "status",
            format!("Server \"{}\" created. Copy the agent token now.", server.name),
        ))
}

pub async fn show(
    Authenticated(user): Authenticated<User>,
    mut server: Server,
    session: Session,
) -> laravel::Result<Page> {
    user.authorize(ServerPolicy::view, &server).await?;

    server.load(Server::inventory_groups).await?;
    let group_ids = server.inventory_groups.iter().map(|g| g.id).collect();
    let group_names = server.inventory_groups.iter().map(|g| g.name.clone()).collect();
    let server_summary = server.summary(group_ids, group_names);

    let groups = InventoryGroup::query()
        .order_by(InventoryGroup::name.asc())
        .get()
        .await?;
    let inventory_groups: Vec<InventoryGroupSummary> =
        groups.iter().map(|g| g.summary(Vec::new(), Vec::new())).collect();

    let ssh_keys: Vec<SshKeySummary> = SshKey::query()
        .order_by(SshKey::name.asc())
        .get()
        .await?
        .iter()
        .map(|key| key.summary(0))
        .collect();

    let public_url = AppSetting::public_url().await?;
    let enrollment = read_enrollment_flash(&session).filter(|flash| flash.server_id == server.id.to_string());

    Ok(inertia::render(
        "Servers/Show",
        props! {
            server => server_summary,
            inventory_groups,
            ssh_keys,
            public_url,
            enrollment,
        },
    ))
}

pub async fn update(mut server: Server, Valid(input): Valid<UpdateServer>) -> laravel::Result<Redirect> {
    db::transaction(async |_| {
        if let Sometimes::Present(name) = input.name {
            let trimmed = name.trim().to_owned();
            if !trimmed.is_empty() && trimmed != server.name {
                let conflict = Server::query()
                    .filter(Server::name.eq(&trimmed) & Server::id.ne(server.id))
                    .exists()
                    .await?;
                if conflict {
                    invalid!(name => "A server with this name already exists.");
                }
                update!(server { name: trimmed }).await?;
            }
        }

        if let Sometimes::Present(description) = input.description {
            update!(server { description }).await?;
        }
        if let Sometimes::Present(ip_address) = input.ip_address {
            update!(server { ip_address }).await?;
        }
        if let Sometimes::Present(ssh_port) = input.ssh_port {
            update!(server { ssh_port }).await?;
        }
        if let Sometimes::Present(ssh_user) = input.ssh_user {
            update!(server { ssh_user }).await?;
        }
        if let Sometimes::Present(ssh_key_id) = input.ssh_key_id {
            update!(server { ssh_key_id }).await?;
        }
        if let Sometimes::Present(traefik_enabled) = input.traefik_enabled {
            update!(server { traefik_enabled }).await?;
        }
        if let Sometimes::Present(host_vars_json) = input.host_vars_json {
            update!(server { host_vars_json }).await?;
        }
        if let Sometimes::Present(group_ids) = input.inventory_group_ids {
            server.inventory_groups().sync(&group_ids).await?;
        }

        Ok(())
    })
    .await?;

    Ok(redirect!(show, &server).with("status", format!("Server \"{}\" updated.", server.name)))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    hub: Inject<AgentHub>,
    server: Server,
) -> laravel::Result<Redirect> {
    user.authorize(ServerPolicy::delete, &server).await?;

    let server_id = server.id;
    let name = server.name.clone();

    hub.disconnect(server_id).await;
    server.delete().await?;

    Ok(redirect!(index).with("status", format!("Server \"{name}\" removed.")))
}

fn read_enrollment_flash(session: &Session) -> Option<EnrollmentSecretFlash> {
    let token = session.get::<String>(FLASH_ENROLLMENT_TOKEN)?;
    let server_id = session.get::<String>(FLASH_ENROLLMENT_SERVER_ID)?;
    Some(EnrollmentSecretFlash { server_id, token })
}
