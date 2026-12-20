use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{
    AppSetting, KEY_INSTANCE_NAME, KEY_PUBLIC_URL, OAuthProvider, OAuthProviderKind, OAuthProviderPolicy,
    OAuthProviderSummary, Server, SshKey, User,
};

#[derive(Clone, Debug, Serialize)]
pub struct GeneralSettings {
    pub instance_name: String,
    pub public_url: String,
}

#[laravel::input]
#[validate(authorize(OAuthProviderPolicy::manage))]
pub struct UpdateGeneralSettings {
    #[validate(required, max_length(120))]
    pub instance_name: String,
    #[validate(required, max_length(255))]
    pub public_url: String,
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(OAuthProviderPolicy::manage, ()).await?;

    render_settings("general").await
}

pub async fn update(Valid(input): Valid<UpdateGeneralSettings>) -> laravel::Result<Redirect> {
    AppSetting::set_value(KEY_INSTANCE_NAME, input.instance_name.trim()).await?;
    AppSetting::set_value(KEY_PUBLIC_URL, input.public_url.trim().trim_end_matches('/')).await?;

    Ok(redirect!(index).with("status", "General settings saved."))
}

pub async fn render_settings(initial_section: &str) -> laravel::Result<Page> {
    let instance_name = AppSetting::instance_name().await?;
    let public_url = AppSetting::public_url().await?;
    let general = GeneralSettings {
        instance_name,
        public_url: public_url.clone(),
    };

    let configured_providers = OAuthProvider::all().await?;
    let oauth_providers: Vec<OAuthProviderSummary> = OAuthProviderKind::ALL
        .into_iter()
        .map(|kind| {
            configured_providers
                .iter()
                .find(|p| p.provider == kind)
                .map(|p| p.summary(&public_url))
                .unwrap_or_else(|| OAuthProviderSummary::unconfigured(kind, &public_url))
        })
        .collect();

    let keys = SshKey::query().order_by(SshKey::created_at.desc()).get().await?;
    let servers = Server::all().await?;
    let ssh_keys: Vec<_> = keys
        .iter()
        .map(|key| {
            let servers_count = servers.iter().filter(|s| s.ssh_key_id == Some(key.id)).count();
            key.summary(servers_count)
        })
        .collect();

    Ok(inertia::render(
        "Settings/Index",
        props! {
            initialSection => initial_section,
            general,
            oauth_providers,
            ssh_keys,
        },
    ))
}
