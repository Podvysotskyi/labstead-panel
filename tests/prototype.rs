use app::models::{Server, User};
use laravel::testing::prelude::*;

#[laravel::test]
async fn authenticated_admin_can_render_all_app_pages(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let server = Server::factory().create().await?;
    let server_path = format!("/servers/{}", server.id);

    let paths = [
        "/",
        "/apps",
        "/apps/observability-stack",
        "/sites",
        "/sites/acme-store",
        "/containers",
        "/servers",
        server_path.as_str(),
        "/registries",
        "/playbooks",
        "/inventory-groups",
        "/github",
        "/cloudflare",
        "/ssh-keys",
        "/settings",
        "/account",
    ];

    for path in paths {
        app.get(path).acting_as(&admin).await.assert_ok();
    }

    app.get("/login").await.assert_ok();

    Ok(())
}
