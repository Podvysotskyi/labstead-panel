use laravel::model::{create, model, update};
use laravel::time::Timestamp;

pub const KEY_INSTANCE_NAME: &str = "instance_name";
pub const KEY_PUBLIC_URL: &str = "public_url";

#[model(table = "app_settings")]
pub struct AppSetting {
    #[key]
    pub key: String,
    pub value: String,
    pub updated_at: Timestamp,
}

impl AppSetting {
    pub async fn get_value(key: &str) -> laravel::Result<Option<String>> {
        Ok(Self::find(key).await?.map(|setting| setting.value))
    }

    pub async fn set_value(key: &str, value: impl Into<String>) -> laravel::Result<Self> {
        let value = value.into();
        let now = laravel::now();

        if let Some(mut existing) = Self::find(key).await? {
            update!(existing { value, updated_at: now }).await?;
            return Ok(existing);
        }

        create!(AppSetting {
            key: key.to_owned(),
            value,
            updated_at: now,
        })
        .await
    }

    pub async fn instance_name() -> laravel::Result<String> {
        if let Some(name) = Self::get_value(KEY_INSTANCE_NAME).await?
            && !name.trim().is_empty()
        {
            return Ok(name);
        }

        Ok(laravel::config().app.name.clone())
    }

    pub async fn public_url() -> laravel::Result<String> {
        if let Some(url) = Self::get_value(KEY_PUBLIC_URL).await?
            && !url.trim().is_empty()
        {
            return Ok(url.trim_end_matches('/').to_owned());
        }

        Ok(laravel::config().app.url.trim_end_matches('/').to_owned())
    }
}
