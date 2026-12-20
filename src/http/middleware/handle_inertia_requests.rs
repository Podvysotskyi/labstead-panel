use laravel::inertia::{self, Props, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::models::{AppSetting, Server, ServerStatus, User};

#[derive(Clone, Debug, Serialize)]
pub struct FleetBadgeSummary {
    pub online_servers: u64,
    pub total_servers: u64,
}

#[derive(Clone, Debug, Serialize)]
pub struct ReverbClientConfig {
    pub enabled: bool,
    pub key: Option<String>,
    pub host: String,
    pub port: u16,
    pub scheme: String,
}

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let app_name = AppSetting::instance_name()
            .await
            .unwrap_or_else(|_| laravel::config().app.name.clone());
        let user = request.user::<User>().await?.map(|user| user.summary());

        let fleet = if user.is_some() {
            let total_servers = Server::query().count().await.unwrap_or(0);
            let online_servers = Server::query()
                .filter(Server::status.eq(ServerStatus::Online))
                .count()
                .await
                .unwrap_or(0);
            Some(FleetBadgeSummary {
                online_servers,
                total_servers,
            })
        } else {
            None
        };

        let status = request
            .session()
            .ok()
            .and_then(|session| session.get::<String>("status"));

        Ok(props! {
            name => app_name,
            auth => serde_json::json!({ "user": user }),
            fleet => fleet,
            status => status,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }

    fn configure(&self, config: inertia::Config) -> inertia::Config {
        config.encrypt_history(true)
    }
}
