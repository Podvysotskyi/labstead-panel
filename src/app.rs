use laravel::foundation::ApplicationBuilder;
use laravel::http::middleware::TokenMismatch;
use laravel::prelude::*;
use laravel::{Application, inertia, model};

use crate::console::stale_servers;
use crate::http::middleware::HandleInertiaRequests;
use crate::models::User;
use crate::routes;
use crate::services::AgentHub;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_services(|app| {
            app.instance(AgentHub::new());
        })
        .booted(async |app| {
            if app.config().app.env != laravel::config::app::Environment::Testing {
                match stale_servers::reset_online_servers_on_boot().await {
                    Ok(count) if count > 0 => {
                        tracing::info!(count, "reset servers to offline on control-plane boot");
                    }
                    Ok(_) => {}
                    Err(error) => {
                        tracing::debug!(%error, "skipped startup server status reset");
                    }
                }
            }
            Ok(())
        })
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .routes(routes::ws::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
        .with_errors(|errors, _| {
            errors.render(|_: &TokenMismatch, request, _| {
                if request.header("X-Inertia").is_some() {
                    return Some(
                        Redirect::back()
                            .status(303)
                            .with("status", "The page expired. Please try again."),
                    );
                }

                None
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
