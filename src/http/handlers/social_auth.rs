use laravel::auth::Auth;
use laravel::auth::social;
use laravel::model::{create, update};
use laravel::prelude::*;

use crate::http::handlers::{account, dashboard, sessions};
use crate::models::{AppSetting, OAuthProvider, OAuthProviderKind, User, UserSocialAccount};

pub async fn redirect(Params(provider_slug): Params<String>) -> laravel::Result<Redirect> {
    let (kind, credentials) = load_ready_provider(&provider_slug).await?;

    social::provider(kind.as_social_provider())
        .client(credentials)
        .redirect()
}

pub async fn callback(Params(provider_slug): Params<String>, auth: Auth<User>) -> laravel::Result<Redirect> {
    let (kind, credentials) = load_ready_provider(&provider_slug).await?;
    let current_user = auth.user().await?;

    let profile = match social::provider(kind.as_social_provider())
        .client(credentials)
        .user()
        .await
    {
        Ok(profile) => profile,
        Err(social::Error::Denied) => {
            return if current_user.is_some() {
                Ok(redirect!(account::show).with("status", "Social account connection cancelled."))
            } else {
                Ok(redirect!(sessions::create).with("status", "Sign-in cancelled."))
            };
        }
        Err(error) => return Err(error.into()),
    };

    if let Some(user) = current_user {
        return link_social_account(&user, kind, &profile).await;
    }

    sign_in_with_social_account(&auth, kind, &profile).await
}

async fn load_ready_provider(slug: &str) -> laravel::Result<(OAuthProviderKind, laravel::config::social::Credentials)> {
    let kind = OAuthProviderKind::from_slug(slug).ok_or_else(|| laravel::abort(404))?;
    let provider = OAuthProvider::first_where(OAuthProvider::provider.eq(kind))
        .await?
        .ok_or_else(|| laravel::abort(404))?;
    let public_url = AppSetting::public_url().await?;
    let credentials = provider.credentials(&public_url).ok_or_else(|| laravel::abort(404))?;

    Ok((kind, credentials))
}

async fn link_social_account(
    user: &User,
    kind: OAuthProviderKind,
    profile: &social::User,
) -> laravel::Result<Redirect> {
    if let Some(existing_by_provider_id) = UserSocialAccount::first_where(
        UserSocialAccount::provider.eq(kind) & UserSocialAccount::provider_id.eq(&profile.id),
    )
    .await?
        && existing_by_provider_id.user_id != user.id
    {
        return Ok(redirect!(account::show).with(
            "status",
            format!(
                "That {} account is already linked to another user.",
                kind.display_name()
            ),
        ));
    }

    let email = profile.email.as_ref().map(|e| e.address.clone());

    if let Some(mut existing) =
        UserSocialAccount::first_where(UserSocialAccount::user_id.eq(user.id) & UserSocialAccount::provider.eq(kind))
            .await?
    {
        update!(existing {
            provider_id: &profile.id,
            email: email.clone(),
            nickname: profile.nickname.clone(),
            avatar_url: profile.avatar.clone(),
        })
        .await?;
    } else {
        create!(UserSocialAccount {
            user_id: user.id,
            provider: kind,
            provider_id: &profile.id,
            email,
            nickname: profile.nickname.clone(),
            avatar_url: profile.avatar.clone(),
        })
        .await?;
    }

    Ok(redirect!(account::show).with("status", format!("Connected {} account.", kind.display_name())))
}

async fn sign_in_with_social_account(
    auth: &Auth<User>,
    kind: OAuthProviderKind,
    profile: &social::User,
) -> laravel::Result<Redirect> {
    if let Some(mut linked) = UserSocialAccount::first_where(
        UserSocialAccount::provider.eq(kind) & UserSocialAccount::provider_id.eq(&profile.id),
    )
    .await?
    {
        let user = User::find_or_fail(linked.user_id).await?;
        let email = profile.email.as_ref().map(|e| e.address.clone());
        update!(linked {
            email,
            nickname: profile.nickname.clone(),
            avatar_url: profile.avatar.clone(),
        })
        .await?;

        auth.login(&user).remember(true).await?;
        return Ok(Redirect::intended(dashboard::index, ()));
    }

    if let Some(verified_email) = profile.verified_email().map(str::to_lowercase)
        && let Some(user) = User::first_where(User::email.eq(&verified_email)).await?
        && user.email_verified_at.is_some()
    {
        let existing_for_provider = UserSocialAccount::first_where(
            UserSocialAccount::user_id.eq(user.id) & UserSocialAccount::provider.eq(kind),
        )
        .await?;

        if existing_for_provider.is_none() {
            create!(UserSocialAccount {
                user_id: user.id,
                provider: kind,
                provider_id: &profile.id,
                email: Some(verified_email),
                nickname: profile.nickname.clone(),
                avatar_url: profile.avatar.clone(),
            })
            .await?;

            auth.login(&user).remember(true).await?;
            return Ok(Redirect::intended(dashboard::index, ()));
        }
    }

    Ok(redirect!(sessions::create).with(
        "status",
        "This account is not authorized to access this Labstead instance.",
    ))
}
