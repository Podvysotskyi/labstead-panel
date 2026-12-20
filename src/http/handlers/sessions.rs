use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, props};
use laravel::prelude::*;
use laravel::rate_limit::Limit;
use serde::Serialize;

use crate::http::handlers::{dashboard, setup};
use crate::models::{AppSetting, OAuthProvider, OAuthProviderKind, User};

#[derive(Clone, Debug, Serialize)]
pub struct LoginOAuthProvider {
    pub provider: OAuthProviderKind,
    pub display_name: String,
    pub redirect_url: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct LoginInput {
    #[transform(lowercase)]
    #[validate(required, email)]
    pub email: String,
    #[validate(required)]
    pub password: Password,
    #[serde(default)]
    pub remember: bool,
}

#[laravel::auth::page(login)]
pub async fn create() -> laravel::Result<Response> {
    if !User::query().exists().await? {
        return Ok(redirect!(setup::create).into_response());
    }

    let instance_name = AppSetting::instance_name().await?;
    let providers = OAuthProvider::query()
        .filter(OAuthProvider::enabled.eq(true))
        .order_by(OAuthProvider::provider.asc())
        .get()
        .await?;

    let oauth_providers: Vec<LoginOAuthProvider> = providers
        .into_iter()
        .filter(OAuthProvider::is_ready)
        .map(|record| LoginOAuthProvider {
            provider: record.provider,
            display_name: record.provider.display_name().to_owned(),
            redirect_url: format!("/auth/{}/redirect", record.provider.as_str()),
        })
        .collect();

    Ok(inertia::render("Auth/Login", props! { instance_name, oauth_providers }).into_response())
}

pub async fn store(auth: Auth<User>, Valid(form): Valid<LoginInput>) -> laravel::Result<Redirect> {
    auth.attempt(&form.email, &form.password)
        .remember(form.remember)
        .throttle(Limit::per_minute(5))
        .await?;

    Ok(Redirect::intended(dashboard::index, ()))
}

pub async fn destroy(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();

    Ok(redirect!(create))
}
