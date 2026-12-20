use laravel::db;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::validation::{Sometimes, invalid};

use crate::models::{InventoryGroup, InventoryGroupPolicy, InventoryGroupSummary, Server, ServerSummary, User};

#[laravel::input]
#[validate(authorize(InventoryGroupPolicy::create))]
pub struct StoreInventoryGroup {
    #[validate(required, max_length(64), unique(InventoryGroup::name))]
    pub name: String,
    #[validate(max_length(500))]
    pub description: Option<String>,
    #[serde(default)]
    pub group_vars_json: Option<serde_json::Value>,
    #[serde(default)]
    pub server_ids: Vec<Uuid>,
}

#[laravel::input]
#[validate(authorize(InventoryGroupPolicy::update, route))]
pub struct UpdateInventoryGroup {
    #[validate(max_length(64))]
    pub name: Sometimes<String>,
    #[validate(max_length(500))]
    pub description: Sometimes<Option<String>>,
    pub group_vars_json: Sometimes<serde_json::Value>,
    pub server_ids: Sometimes<Vec<Uuid>>,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(InventoryGroupPolicy::view_any, ()).await?;

    render_automation_page("inventory").await
}

pub async fn render_automation_page(initial_tab: &str) -> laravel::Result<Page> {
    let groups = InventoryGroup::query()
        .with(InventoryGroup::servers)
        .order_by(InventoryGroup::name.asc())
        .get()
        .await?;

    let inventory_groups: Vec<InventoryGroupSummary> = groups
        .iter()
        .map(|group| {
            let server_ids = group.servers.iter().map(|s| s.id).collect();
            let server_names = group.servers.iter().map(|s| s.name.clone()).collect();
            group.summary(server_ids, server_names)
        })
        .collect();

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

    Ok(inertia::render(
        "Playbooks/Index",
        props! {
            initialTab => initial_tab,
            inventory_groups,
            servers => server_summaries,
        },
    ))
}

pub async fn store(Valid(input): Valid<StoreInventoryGroup>) -> laravel::Result<Redirect> {
    let slug = input.name.trim().to_owned();
    validate_group_slug(&slug)?;

    let group_vars = input.group_vars_json.unwrap_or_else(|| serde_json::json!({}));

    let group = db::transaction(async |_| {
        let group = create!(InventoryGroup {
            name: &slug,
            description: input.description.as_deref().map(str::trim).map(str::to_owned),
            group_vars_json: group_vars,
        })
        .await?;

        if !input.server_ids.is_empty() {
            group.servers().sync(&input.server_ids).await?;
        }

        Ok(group)
    })
    .await?;

    Ok(redirect!(index).with("status", format!("Inventory group \"{}\" created.", group.name)))
}

pub async fn update(
    mut inventory_group: InventoryGroup,
    Valid(input): Valid<UpdateInventoryGroup>,
) -> laravel::Result<Redirect> {
    db::transaction(async |_| {
        if let Sometimes::Present(name) = input.name {
            let slug = name.trim().to_owned();
            validate_group_slug(&slug)?;
            if slug != inventory_group.name {
                let conflict = InventoryGroup::query()
                    .filter(InventoryGroup::name.eq(&slug) & InventoryGroup::id.ne(inventory_group.id))
                    .exists()
                    .await?;
                if conflict {
                    invalid!(name => "An inventory group with this name already exists.");
                }
                update!(inventory_group { name: slug }).await?;
            }
        }

        if let Sometimes::Present(description) = input.description {
            update!(inventory_group { description }).await?;
        }
        if let Sometimes::Present(group_vars_json) = input.group_vars_json {
            update!(inventory_group { group_vars_json }).await?;
        }
        if let Sometimes::Present(server_ids) = input.server_ids {
            inventory_group.servers().sync(&server_ids).await?;
        }

        Ok(())
    })
    .await?;

    Ok(redirect!(index).with(
        "status",
        format!("Inventory group \"{}\" updated.", inventory_group.name),
    ))
}

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    inventory_group: InventoryGroup,
) -> laravel::Result<Redirect> {
    user.authorize(InventoryGroupPolicy::delete, &inventory_group).await?;

    let name = inventory_group.name.clone();
    inventory_group.delete().await?;

    Ok(redirect!(index).with("status", format!("Inventory group \"{name}\" deleted.")))
}

fn validate_group_slug(slug: &str) -> laravel::Result<()> {
    let mut chars = slug.chars();
    let valid = matches!(chars.next(), Some(c) if c.is_ascii_lowercase())
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '_' | '-'));

    if !valid {
        invalid!(name => "Group name must start with a lowercase letter and contain only lowercase letters, numbers, underscores, or hyphens.");
    }

    Ok(())
}
