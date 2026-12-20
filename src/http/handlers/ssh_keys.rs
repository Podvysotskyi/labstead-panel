use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use laravel::inertia::Page;
use laravel::model::create;
use laravel::prelude::*;
use laravel::process::Process;
use laravel::str;
use laravel::validation::invalid;

use crate::http::handlers::settings;
use crate::models::{SshKey, SshKeyPolicy, User};

struct EphemeralKeyDir {
    path: PathBuf,
}

impl EphemeralKeyDir {
    async fn create() -> std::io::Result<Self> {
        let dir = std::env::temp_dir().join(format!("labstead-sshgen-{}", str::ulid()));
        tokio::fs::create_dir_all(&dir).await?;
        tokio::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700)).await?;
        Ok(Self { path: dir })
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for EphemeralKeyDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

#[laravel::input]
#[validate(authorize(SshKeyPolicy::create))]
pub struct StoreSshKey {
    #[validate(required, max_length(120), unique(SshKey::name))]
    pub name: String,
    #[serde(default = "default_mode")]
    #[validate(one_of(["generate", "import"]))]
    pub mode: String,
    pub private_key: Option<String>,
    pub public_key: Option<String>,
    pub passphrase: Option<String>,
}

fn default_mode() -> String {
    "generate".to_owned()
}

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
    user.authorize(SshKeyPolicy::view_any, ()).await?;

    settings::render_settings("ssh-keys").await
}

pub async fn store(Valid(input): Valid<StoreSshKey>) -> laravel::Result<Redirect> {
    let (private_key, public_key, passphrase) = if input.mode == "generate" {
        let (priv_pem, pub_key) = generate_ed25519_keypair(&input.name).await?;
        (priv_pem, pub_key, None)
    } else {
        let Some(priv_pem) = input
            .private_key
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
        else {
            invalid!(private_key => "Private key is required when importing an SSH key.");
        };

        let Some(pub_key) = input
            .public_key
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
        else {
            invalid!(public_key => "Public key is required when importing an SSH key.");
        };

        let pass = input.passphrase.as_deref().filter(|s| !s.is_empty()).map(str::to_owned);

        (priv_pem, pub_key, pass)
    };

    let fingerprint = SshKey::compute_fingerprint(&public_key);

    create!(SshKey {
        name: input.name.trim(),
        private_key_encrypted: private_key,
        public_key: &public_key,
        passphrase_encrypted: passphrase,
        fingerprint: &fingerprint,
    })
    .await?;

    Ok(redirect!(index).with("status", format!("SSH key \"{}\" saved.", input.name.trim())))
}

pub async fn destroy(Authenticated(user): Authenticated<User>, ssh_key: SshKey) -> laravel::Result<Redirect> {
    user.authorize(SshKeyPolicy::delete, &ssh_key).await?;

    let name = ssh_key.name.clone();
    ssh_key.delete().await?;

    Ok(redirect!(index).with("status", format!("SSH key \"{name}\" deleted.")))
}

async fn generate_ed25519_keypair(label: &str) -> laravel::Result<(String, String)> {
    let temp_dir = EphemeralKeyDir::create().await?;
    let key_path = temp_dir.path().join("id_ed25519");
    let key_path_str = key_path.to_string_lossy().into_owned();
    let comment = format!("labstead-{}", label.slug());

    Process::new([
        "ssh-keygen",
        "-t",
        "ed25519",
        "-N",
        "",
        "-C",
        comment.as_str(),
        "-f",
        key_path_str.as_str(),
    ])
    .timeout(15.seconds())
    .run()
    .await?
    .ensure_successful()?;

    let pub_path = temp_dir.path().join("id_ed25519.pub");
    let private_key = tokio::fs::read_to_string(&key_path).await?;
    let public_key = tokio::fs::read_to_string(&pub_path).await?;

    Ok((private_key, public_key.trim().to_owned()))
}
