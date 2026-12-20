use app::models::{AppSetting, KEY_INSTANCE_NAME, User};
use laravel::testing::prelude::*;

#[laravel::test]
async fn empty_database_redirects_home_and_login_to_setup(app: Application) -> laravel::Result<()> {
    app.get("/").await.assert_redirect_to("/setup");
    app.get("/login").await.assert_redirect_to("/setup");
    app.get("/setup")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Auth/Setup");

    Ok(())
}

#[laravel::test]
async fn first_run_setup_creates_admin_and_locks_registration(app: Application) -> laravel::Result<()> {
    let response = app
        .post("/setup")
        .form([
            ("name", "Homelab Admin"),
            ("email", "admin@homelab.local"),
            ("password", "super-secret-pass-123"),
            ("password_confirmation", "super-secret-pass-123"),
            ("instance_name", "My Homelab"),
            ("public_url", "https://labstead.local"),
        ])
        .await;

    response.assert_redirect_to("/");

    let user = User::first_where(User::email.eq("admin@homelab.local"))
        .await?
        .expect("admin user should exist");
    assert_eq!(user.name, "Homelab Admin");
    assert_eq!(AppSetting::instance_name().await?, "My Homelab");
    assert_eq!(AppSetting::public_url().await?, "https://labstead.local");
    assert_eq!(
        AppSetting::get_value(KEY_INSTANCE_NAME).await?.as_deref(),
        Some("My Homelab")
    );

    // Authenticated session from setup can view Command Center.
    app.get("/")
        .with_cookies_from(&response)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard");

    // Setup is permanently locked once 1 admin exists.
    app.get("/setup").await.assert_redirect_to("/login");
    app.post("/setup")
        .form([
            ("name", "Intruder"),
            ("email", "intruder@example.com"),
            ("password", "intruder-pass-123"),
            ("password_confirmation", "intruder-pass-123"),
        ])
        .await
        .assert_not_found();

    assert_eq!(User::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn login_rejects_bad_password_and_throttles_attempts(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    // 5 failed attempts hit the 5/min throttle ceiling.
    for _ in 0..5 {
        app.post("/login")
            .form([("email", user.email.as_str()), ("password", "wrong-password")])
            .await
            .assert_redirect()
            .assert_invalid(&["email"]);
    }

    // 6th attempt is throttled even with the right password.
    let throttled = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    throttled.assert_redirect().assert_invalid(&["email"]);

    // After advancing time past the throttle window, valid credentials sign in.
    app.travel(65.seconds());
    let login = app
        .post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await;
    login.assert_redirect_to("/");

    app.get("/").with_cookies_from(&login).await.assert_ok();

    // Logout clears the session.
    let logout = app.delete("/logout").with_cookies_from(&login).await;
    logout.assert_redirect_to("/login");

    app.get("/servers")
        .with_cookies_from(&logout)
        .await
        .assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn guests_cannot_access_protected_routes(app: Application) -> laravel::Result<()> {
    let _admin = User::factory().create().await?;

    for path in [
        "/",
        "/servers",
        "/ssh-keys",
        "/inventory-groups",
        "/settings",
        "/account",
        "/ws/terminals/term_01test",
    ] {
        app.get(path).await.assert_redirect_to("/login");
    }

    app.get("/servers")
        .header("Accept", "application/json")
        .await
        .assert_unauthorized();

    Ok(())
}
