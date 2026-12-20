use laravel::model::{create, update};
use laravel::prelude::*;

use crate::http::handlers::settings;
use crate::models::{OAuthProvider, OAuthProviderKind, OAuthProviderPolicy};

#[laravel::input]
#[validate(authorize(OAuthProviderPolicy::manage))]
pub struct UpdateOAuthProvider {
    #[serde(default)]
    pub enabled: bool,
    #[validate(max_length(255))]
    pub client_id: Option<String>,
    #[validate(max_length(512))]
    pub client_secret: Option<String>,
    #[serde(default)]
    pub clear_client_secret: bool,
}

pub async fn update(
    Params(provider_slug): Params<String>,
    Valid(input): Valid<UpdateOAuthProvider>,
) -> laravel::Result<Redirect> {
    let kind = OAuthProviderKind::from_slug(&provider_slug).ok_or_else(|| laravel::abort(404))?;
    let client_id = input.client_id.unwrap_or_default().trim().to_owned();
    let new_secret = input
        .client_secret
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned);

    if let Some(mut existing) = OAuthProvider::first_where(OAuthProvider::provider.eq(kind)).await? {
        if input.clear_client_secret {
            update!(existing {
                enabled: input.enabled,
                client_id: &client_id,
                client_secret_encrypted: None::<String>,
            })
            .await?;
        } else if let Some(secret) = new_secret {
            update!(existing {
                enabled: input.enabled,
                client_id: &client_id,
                client_secret_encrypted: Some(secret),
            })
            .await?;
        } else {
            update!(existing {
                enabled: input.enabled,
                client_id: &client_id,
            })
            .await?;
        }
    } else {
        create!(OAuthProvider {
            provider: kind,
            enabled: input.enabled,
            client_id: &client_id,
            client_secret_encrypted: new_secret,
        })
        .await?;
    }

    Ok(redirect!(settings::index).with("status", format!("{} OAuth settings saved.", kind.display_name())))
}
