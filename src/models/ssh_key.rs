use base64::Engine;
use base64::engine::general_purpose::STANDARD_NO_PAD;
use laravel::auth::policy;
use laravel::crypt::Encrypted;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::str::Uuid;
use laravel::time::Timestamp;
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::models::User;

#[model(table = "ssh_keys")]
pub struct SshKey {
    pub id: Uuid,
    pub name: String,
    #[serde(skip)]
    pub private_key_encrypted: Encrypted<String>,
    pub public_key: String,
    #[serde(skip)]
    pub passphrase_encrypted: Option<Encrypted<String>>,
    pub fingerprint: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl SshKey {
    pub fn compute_fingerprint(public_key: &str) -> String {
        let trimmed = public_key.trim();
        let parts: Vec<&str> = trimmed.split_whitespace().collect();
        let digest = if parts.len() >= 2
            && let Ok(raw) = base64::engine::general_purpose::STANDARD.decode(parts[1])
        {
            Sha256::digest(raw)
        } else {
            Sha256::digest(trimmed.as_bytes())
        };

        format!("SHA256:{}", STANDARD_NO_PAD.encode(digest))
    }

    pub fn summary(&self, servers_count: usize) -> SshKeySummary {
        SshKeySummary {
            id: self.id,
            name: self.name.clone(),
            public_key: self.public_key.clone(),
            fingerprint: self.fingerprint.clone(),
            has_passphrase: self.passphrase_encrypted.is_some(),
            servers_count,
            created_at: self.created_at.to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct SshKeySummary {
    pub id: Uuid,
    pub name: String,
    pub public_key: String,
    pub fingerprint: String,
    pub has_passphrase: bool,
    pub servers_count: usize,
    pub created_at: String,
}

pub struct SshKeyPolicy;

#[policy]
impl SshKeyPolicy {
    pub fn view_any(_user: &User) -> bool {
        true
    }

    pub fn create(_user: &User) -> bool {
        true
    }

    pub fn delete(_user: &User, _ssh_key: &SshKey) -> bool {
        true
    }
}

#[factory(SshKey)]
pub struct SshKeyFactory;

impl SshKeyFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<SshKey> {
        let public_key = format!(
            "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestKeyMaterial{} admin@homelab",
            fake.unique().number(1000..=999999)
        );
        let fingerprint = SshKey::compute_fingerprint(&public_key);

        create!(SshKey {
            name: format!("key-{}", fake.unique().number(1000..=999999)),
            private_key_encrypted:
                "-----BEGIN OPENSSH PRIVATE KEY-----\ntest-private-key\n-----END OPENSSH PRIVATE KEY-----\n".to_owned(),
            public_key,
            passphrase_encrypted: None::<String>,
            fingerprint,
        })
    }
}
