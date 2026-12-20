use laravel::auth::policy;
use laravel::model::{BelongsToMany, Faker, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::{Server, User};

#[model(table = "inventory_groups")]
pub struct InventoryGroup {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    #[default]
    pub group_vars_json: serde_json::Value,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to_many(table = "inventory_group_server")]
    pub servers: BelongsToMany<Server>,
}

impl InventoryGroup {
    pub fn summary(&self, server_ids: Vec<Uuid>, server_names: Vec<String>) -> InventoryGroupSummary {
        let servers_count = server_ids.len();
        InventoryGroupSummary {
            id: self.id,
            name: self.name.clone(),
            description: self.description.clone(),
            group_vars: self.group_vars_json.clone(),
            server_ids,
            server_names,
            servers_count,
            created_at: self.created_at.to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct InventoryGroupSummary {
    pub id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub group_vars: serde_json::Value,
    pub server_ids: Vec<Uuid>,
    pub server_names: Vec<String>,
    pub servers_count: usize,
    pub created_at: String,
}

pub struct InventoryGroupPolicy;

#[policy]
impl InventoryGroupPolicy {
    pub fn view_any(_user: &User) -> bool {
        true
    }

    pub fn create(_user: &User) -> bool {
        true
    }

    pub fn update(_user: &User, _group: &InventoryGroup) -> bool {
        true
    }

    pub fn delete(_user: &User, _group: &InventoryGroup) -> bool {
        true
    }
}

#[factory(InventoryGroup)]
pub struct InventoryGroupFactory;

impl InventoryGroupFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<InventoryGroup> {
        create!(InventoryGroup {
            name: format!("group_{}", fake.unique().number(1000..=999999)),
            description: Some("Homelab inventory group".to_owned()),
        })
    }
}
