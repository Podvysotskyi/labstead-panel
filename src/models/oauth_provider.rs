use laravel::auth::policy;
use laravel::auth::social::Provider as SocialProvider;
use laravel::config::social::Credentials;
use laravel::crypt::Encrypted;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::User;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum OAuthProviderKind {
    Google,
    Github,
}

impl OAuthProviderKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Github => "github",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::Google => "Google",
            Self::Github => "GitHub",
        }
    }

    pub fn from_slug(slug: &str) -> Option<Self> {
        match slug {
            "google" => Some(Self::Google),
            "github" => Some(Self::Github),
            _ => None,
        }
    }

    pub fn as_social_provider(self) -> SocialProvider {
        match self {
            Self::Google => SocialProvider::GOOGLE,
            Self::Github => SocialProvider::GITHUB,
        }
    }

    pub const ALL: [Self; 2] = [Self::Google, Self::Github];
}

#[model(table = "oauth_providers")]
pub struct OAuthProvider {
    pub id: Uuid,
    pub provider: OAuthProviderKind,
    #[default]
    pub enabled: bool,
    #[default]
    pub client_id: String,
    #[serde(skip)]
    pub client_secret_encrypted: Option<Encrypted<String>>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl OAuthProvider {
    pub fn has_client_secret(&self) -> bool {
        self.client_secret_encrypted
            .as_ref()
            .is_some_and(|secret| !secret.is_empty())
    }

    pub fn is_ready(&self) -> bool {
        self.enabled && !self.client_id.trim().is_empty() && self.has_client_secret()
    }

    pub fn credentials(&self, public_url: &str) -> Option<Credentials> {
        if !self.is_ready() {
            return None;
        }

        let secret = self.client_secret_encrypted.as_ref()?.as_str().to_owned();
        let redirect = format!(
            "{}/auth/{}/callback",
            public_url.trim_end_matches('/'),
            self.provider.as_str()
        );

        Some(Credentials {
            client_id: self.client_id.clone(),
            client_secret: secret,
            redirect: Some(redirect),
        })
    }

    pub fn summary(&self, public_url: &str) -> OAuthProviderSummary {
        OAuthProviderSummary {
            provider: self.provider,
            display_name: self.provider.display_name().to_owned(),
            enabled: self.enabled,
            client_id: self.client_id.clone(),
            has_client_secret: self.has_client_secret(),
            is_ready: self.is_ready(),
            callback_url: format!(
                "{}/auth/{}/callback",
                public_url.trim_end_matches('/'),
                self.provider.as_str()
            ),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct OAuthProviderSummary {
    pub provider: OAuthProviderKind,
    pub display_name: String,
    pub enabled: bool,
    pub client_id: String,
    pub has_client_secret: bool,
    pub is_ready: bool,
    pub callback_url: String,
}

impl OAuthProviderSummary {
    pub fn unconfigured(provider: OAuthProviderKind, public_url: &str) -> Self {
        Self {
            provider,
            display_name: provider.display_name().to_owned(),
            enabled: false,
            client_id: String::new(),
            has_client_secret: false,
            is_ready: false,
            callback_url: format!(
                "{}/auth/{}/callback",
                public_url.trim_end_matches('/'),
                provider.as_str()
            ),
        }
    }
}

pub struct OAuthProviderPolicy;

#[policy]
impl OAuthProviderPolicy {
    pub fn manage(_user: &User) -> bool {
        true
    }
}

#[factory(OAuthProvider)]
pub struct OAuthProviderFactory;

impl OAuthProviderFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<OAuthProvider> {
        create!(OAuthProvider {
            provider: OAuthProviderKind::Google,
            enabled: true,
            client_id: format!("client-{}", fake.unique().number(1000..=999999)),
            client_secret_encrypted: Some("test-oauth-client-secret".to_owned()),
        })
    }

    pub fn github(self) -> Self {
        self.state(|record, _| record.provider(OAuthProviderKind::Github))
    }

    pub fn disabled(self) -> Self {
        self.state(|record, _| record.enabled(false))
    }
}
