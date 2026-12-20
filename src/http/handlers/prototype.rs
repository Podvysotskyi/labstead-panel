use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::http::handlers::{inventory_groups, settings};

pub async fn apps_index() -> Page {
    inertia::render("Apps/Index", props! {})
}

pub async fn apps_show(Params(app_id): Params<String>) -> Page {
    inertia::render("Apps/Show", props! { appId => app_id })
}

pub async fn sites_index() -> Page {
    inertia::render("Sites/Index", props! {})
}

pub async fn sites_show(Params(site_id): Params<String>) -> Page {
    inertia::render("Sites/Show", props! { siteId => site_id })
}

pub async fn registries_index() -> Page {
    inertia::render("Registries/Index", props! {})
}

pub async fn playbooks_index() -> laravel::Result<Page> {
    inventory_groups::render_automation_page("playbooks").await
}

pub async fn github_index() -> laravel::Result<Page> {
    settings::render_settings("github").await
}

pub async fn cloudflare_index() -> laravel::Result<Page> {
    settings::render_settings("cloudflare").await
}
