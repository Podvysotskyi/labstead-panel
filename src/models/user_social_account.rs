use laravel::auth::policy;
use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;

use crate::models::{OAuthProviderKind, User};

#[model(table = "user_social_accounts")]
pub struct UserSocialAccount {
    pub id: Uuid,
    pub user_id: Uuid,
    pub provider: OAuthProviderKind,
    pub provider_id: String,
    pub email: Option<String>,
    pub nickname: Option<String>,
    pub avatar_url: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub user: BelongsTo<User>,
}

impl UserSocialAccount {
    pub fn summary(&self) -> UserSocialAccountSummary {
        UserSocialAccountSummary {
            id: self.id,
            provider: self.provider,
            display_name: self.provider.display_name().to_owned(),
            email: self.email.clone(),
            nickname: self.nickname.clone(),
            avatar_url: self.avatar_url.clone(),
            connected_at: self.created_at.to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct UserSocialAccountSummary {
    pub id: Uuid,
    pub provider: OAuthProviderKind,
    pub display_name: String,
    pub email: Option<String>,
    pub nickname: Option<String>,
    pub avatar_url: Option<String>,
    pub connected_at: String,
}

pub struct UserSocialAccountPolicy;

#[policy]
impl UserSocialAccountPolicy {
    pub fn delete(user: &User, account: &UserSocialAccount) -> bool {
        user.id == account.user_id
    }
}

#[factory(UserSocialAccount)]
pub struct UserSocialAccountFactory;

impl UserSocialAccountFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<UserSocialAccount> {
        create!(UserSocialAccount {
            user: User::factory(),
            provider: OAuthProviderKind::Google,
            provider_id: format!("provider-{}", fake.unique().number(1000..=999999)),
            email: Some(fake.email()),
            nickname: None::<String>,
            avatar_url: None::<String>,
        })
    }

    pub fn github(self) -> Self {
        self.state(|record, _| record.provider(OAuthProviderKind::Github))
    }
}
