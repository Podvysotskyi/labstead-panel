use crate::protocol::telemetry::HostMetrics;
use laravel::auth::policy;
use laravel::model::{BelongsTo, BelongsToMany, Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use rand::RngExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

use crate::models::{InventoryGroup, SshKey, User};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ServerStatus {
    Pending,
    Online,
    Offline,
    Error,
}

#[model(table = "servers")]
pub struct Server {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub hostname: Option<String>,
    pub ip_address: Option<String>,
    #[default]
    pub ssh_port: i32,
    #[default]
    pub ssh_user: String,
    pub ssh_key_id: Option<Uuid>,
    #[serde(skip)]
    pub token_hash: String,
    pub token_prefix: String,
    #[default]
    pub status: ServerStatus,
    pub agent_version: Option<String>,
    pub os_name: Option<String>,
    pub kernel_version: Option<String>,
    pub arch: Option<String>,
    pub cpu_cores: Option<i32>,
    pub total_memory_bytes: Option<i64>,
    pub docker_version: Option<String>,
    pub last_seen_at: Option<Timestamp>,
    pub latest_metrics_json: Option<serde_json::Value>,
    #[default]
    pub host_vars_json: serde_json::Value,
    #[default]
    pub traefik_enabled: bool,
    pub traefik_config_json: Option<serde_json::Value>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub ssh_key: BelongsTo<Option<SshKey>>,
    #[belongs_to_many(table = "inventory_group_server")]
    pub inventory_groups: BelongsToMany<InventoryGroup>,
}

impl Server {
    /// Generates a 256-bit random agent bearer token and returns `(raw_token, token_hash, token_prefix)`.
    pub fn generate_token() -> (String, String, String) {
        let mut bytes = [0u8; 32];
        rand::rng().fill(&mut bytes);
        let raw_token = format!("lst_{}", hex::encode(bytes));
        let token_hash = Self::hash_token(&raw_token);
        let token_prefix = raw_token.chars().take(12).collect();

        (raw_token, token_hash, token_prefix)
    }

    pub fn hash_token(raw_token: &str) -> String {
        hex::encode(Sha256::digest(raw_token.as_bytes()))
    }

    pub fn verify_token_hash(stored_hash: &str, candidate_token: &str) -> bool {
        let candidate_hash = Self::hash_token(candidate_token);
        stored_hash.as_bytes().ct_eq(candidate_hash.as_bytes()).into()
    }

    pub fn latest_metrics(&self) -> Option<HostMetrics> {
        self.latest_metrics_json
            .as_ref()
            .and_then(|value| serde_json::from_value(value.clone()).ok())
    }

    pub fn summary(&self, group_ids: Vec<Uuid>, group_names: Vec<String>) -> ServerSummary {
        ServerSummary {
            id: self.id,
            name: self.name.clone(),
            description: self.description.clone(),
            hostname: self.hostname.clone(),
            ip_address: self.ip_address.clone(),
            ssh_port: self.ssh_port,
            ssh_user: self.ssh_user.clone(),
            ssh_key_id: self.ssh_key_id,
            token_prefix: self.token_prefix.clone(),
            status: self.status,
            agent_version: self.agent_version.clone(),
            os_name: self.os_name.clone(),
            kernel_version: self.kernel_version.clone(),
            arch: self.arch.clone(),
            cpu_cores: self.cpu_cores,
            total_memory_bytes: self.total_memory_bytes,
            docker_version: self.docker_version.clone(),
            last_seen_at: self.last_seen_at.map(|ts| ts.to_string()),
            latest_metrics: self.latest_metrics(),
            host_vars: self.host_vars_json.clone(),
            traefik_enabled: self.traefik_enabled,
            group_ids,
            group_names,
            created_at: self.created_at.to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct ServerSummary {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub hostname: Option<String>,
    pub ip_address: Option<String>,
    pub ssh_port: i32,
    pub ssh_user: String,
    pub ssh_key_id: Option<Uuid>,
    pub token_prefix: String,
    pub status: ServerStatus,
    pub agent_version: Option<String>,
    pub os_name: Option<String>,
    pub kernel_version: Option<String>,
    pub arch: Option<String>,
    pub cpu_cores: Option<i32>,
    pub total_memory_bytes: Option<i64>,
    pub docker_version: Option<String>,
    pub last_seen_at: Option<String>,
    pub latest_metrics: Option<HostMetrics>,
    pub host_vars: serde_json::Value,
    pub traefik_enabled: bool,
    pub group_ids: Vec<Uuid>,
    pub group_names: Vec<String>,
    pub created_at: String,
}

pub struct ServerPolicy;

#[policy]
impl ServerPolicy {
    pub fn view_any(_user: &User) -> bool {
        true
    }

    pub fn view(_user: &User, _server: &Server) -> bool {
        true
    }

    pub fn create(_user: &User) -> bool {
        true
    }

    pub fn update(_user: &User, _server: &Server) -> bool {
        true
    }

    pub fn delete(_user: &User, _server: &Server) -> bool {
        true
    }
}

#[factory(Server)]
pub struct ServerFactory;

impl ServerFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Server> {
        let (_, token_hash, token_prefix) = Server::generate_token();

        create!(Server {
            name: format!("server-{}", fake.unique().number(1000..=999999)),
            description: Some("Homelab worker node".to_owned()),
            hostname: Some("homelab-node.local".to_owned()),
            ip_address: Some("10.0.10.10".to_owned()),
            ssh_key_id: None::<Uuid>,
            token_hash,
            token_prefix,
            agent_version: None::<String>,
            os_name: None::<String>,
            kernel_version: None::<String>,
            arch: None::<String>,
            cpu_cores: None::<i32>,
            total_memory_bytes: None::<i64>,
            docker_version: None::<String>,
            last_seen_at: None::<Timestamp>,
            latest_metrics_json: None::<serde_json::Value>,
            traefik_config_json: None::<serde_json::Value>,
        })
    }

    pub fn online(self) -> Self {
        self.state(|server, _| server.status(ServerStatus::Online).last_seen_at(Some(laravel::now())))
    }

    pub fn offline(self) -> Self {
        self.state(|server, _| server.status(ServerStatus::Offline))
    }
}
