use laravel::auth::policy;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Server, User};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum DockerNetworkDriver {
    #[default]
    Bridge,
    Macvlan,
    Ipvlan,
}

impl DockerNetworkDriver {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Bridge => "bridge",
            Self::Macvlan => "macvlan",
            Self::Ipvlan => "ipvlan",
        }
    }
}

#[model(table = "docker_networks")]
pub struct DockerNetwork {
    pub id: Uuid,
    pub server_id: Uuid,
    pub name: String,
    #[default]
    pub driver: DockerNetworkDriver,
    pub subnet: Option<String>,
    pub gateway: Option<String>,
    #[default]
    pub is_internal: bool,
    #[default]
    pub is_attachable: bool,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to(foreign_key = "server_id")]
    pub server: BelongsTo<Server>,
}

impl DockerNetwork {
    pub fn summary(&self) -> DockerNetworkSummary {
        DockerNetworkSummary {
            id: self.id,
            server_id: self.server_id,
            name: self.name.clone(),
            driver: self.driver,
            subnet: self.subnet.clone(),
            gateway: self.gateway.clone(),
            is_internal: self.is_internal,
            is_attachable: self.is_attachable,
            created_at: self.created_at.to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct DockerNetworkSummary {
    pub id: Uuid,
    pub server_id: Uuid,
    pub name: String,
    pub driver: DockerNetworkDriver,
    pub subnet: Option<String>,
    pub gateway: Option<String>,
    pub is_internal: bool,
    pub is_attachable: bool,
    pub created_at: String,
}

pub struct DockerNetworkPolicy;

#[policy]
impl DockerNetworkPolicy {
    pub fn view_any(_user: &User) -> bool {
        true
    }

    pub fn create(_user: &User) -> bool {
        true
    }

    pub fn delete(_user: &User, _network: &DockerNetwork) -> bool {
        true
    }
}

#[factory(DockerNetwork)]
pub struct DockerNetworkFactory;

impl DockerNetworkFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<DockerNetwork> {
        create!(DockerNetwork {
            server: Server::factory(),
            name: format!("net-{}", fake.unique().number(1000..=999999)),
            driver: DockerNetworkDriver::Bridge,
            is_internal: false,
            is_attachable: true,
        })
    }
}
