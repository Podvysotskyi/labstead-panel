use laravel::auth::Auth;
use laravel::db;
use laravel::hash::Password;
use laravel::inertia::{self, props};
use laravel::model::create;
use laravel::prelude::*;

use crate::http::handlers::{dashboard, sessions};
use crate::models::{AppSetting, KEY_INSTANCE_NAME, KEY_PUBLIC_URL, User};

#[laravel::input]
#[validate(anyone)]
pub struct SetupAdmin {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255))]
    pub email: String,
    #[validate(required, password, confirmed)]
    pub password: Password,
    #[validate(max_length(120))]
    pub instance_name: Option<String>,
    #[validate(max_length(255))]
    pub public_url: Option<String>,
}

pub async fn create() -> laravel::Result<Response> {
    if User::query().exists().await? {
        return Ok(redirect!(sessions::create).into_response());
    }

    let instance_name = AppSetting::instance_name().await?;
    let public_url = AppSetting::public_url().await?;

    Ok(inertia::render("Auth/Setup", props! { instance_name, public_url }).into_response())
}

pub async fn store(auth: Auth<User>, Valid(input): Valid<SetupAdmin>) -> laravel::Result<Redirect> {
    if User::query().exists().await? {
        return Err(laravel::abort(404));
    }

    let user = db::transaction(async |_| {
        if User::query().exists().await? {
            return Err(laravel::abort(404));
        }

        let user = create!(User {
            name: &input.name,
            email: &input.email,
            email_verified_at: Some(laravel::now()),
            password: &input.password,
        })
        .await?;

        if let Some(instance_name) = input.instance_name.as_deref()
            && !instance_name.trim().is_empty()
        {
            AppSetting::set_value(KEY_INSTANCE_NAME, instance_name.trim()).await?;
        }

        if let Some(public_url) = input.public_url.as_deref()
            && !public_url.trim().is_empty()
        {
            AppSetting::set_value(KEY_PUBLIC_URL, public_url.trim().trim_end_matches('/')).await?;
        }

        Ok(user)
    })
    .await?;

    auth.login(&user).remember(true).await?;

    Ok(redirect!(dashboard::index).with("status", "Admin account created. Welcome to Labstead."))
}
