use laravel::prelude::*;

use crate::http::handlers::account;
use crate::models::{OAuthProviderKind, User, UserSocialAccount, UserSocialAccountPolicy};

pub async fn destroy(
    Authenticated(user): Authenticated<User>,
    Params(provider_slug): Params<String>,
) -> laravel::Result<Redirect> {
    let kind = OAuthProviderKind::from_slug(&provider_slug).ok_or_else(|| laravel::abort(404))?;
    let social_account =
        UserSocialAccount::first_where(UserSocialAccount::user_id.eq(user.id) & UserSocialAccount::provider.eq(kind))
            .await?
            .ok_or_else(|| laravel::abort(404))?;

    user.authorize(UserSocialAccountPolicy::delete, &social_account).await?;

    social_account.delete().await?;

    Ok(redirect!(account::show).with("status", format!("Disconnected {} account.", kind.display_name())))
}
