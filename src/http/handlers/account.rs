use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;

use crate::models::{AppSetting, OAuthProvider, OAuthProviderKind, OAuthProviderSummary, User, UserSocialAccount};

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateProfile {
    #[validate(required, max_length(255))]
    pub name: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255))]
    pub email: String,
}

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    let public_url = AppSetting::public_url().await?;
    let linked_accounts = UserSocialAccount::query()
        .filter(UserSocialAccount::user_id.eq(user.id))
        .order_by(UserSocialAccount::provider.asc())
        .get()
        .await?;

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

    let social_accounts: Vec<_> = linked_accounts.iter().map(UserSocialAccount::summary).collect();
    let user_summary = user.summary();

    Ok(inertia::render(
        "Account/Index",
        props! {
            initialSection => "profile",
            user => user_summary,
            social_accounts,
            oauth_providers,
        },
    ))
}

pub async fn update(
    Authenticated(mut user): Authenticated<User>,
    Valid(input): Valid<UpdateProfile>,
) -> laravel::Result<Redirect> {
    update!(user {
        name: &input.name,
        email: &input.email,
    })
    .await?;

    Ok(redirect!(show).with("status", "Profile updated."))
}
