use app::models::{OAuthProvider, OAuthProviderKind, User, UserSocialAccount};
use laravel::auth::social::{self, Provider};
use laravel::testing::prelude::*;

#[laravel::test]
async fn admin_can_configure_oauth_providers_without_exposing_client_secret(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    let secret = "gh-super-secret-oauth-client-value-999";

    app.patch("/settings/oauth/github")
        .acting_as(&admin)
        .form([
            ("enabled", "true"),
            ("client_id", "Ov23liLabsteadTest"),
            ("client_secret", secret),
        ])
        .await
        .assert_redirect_to("/settings");

    let provider = OAuthProvider::first_where(OAuthProvider::provider.eq(OAuthProviderKind::Github))
        .await?
        .expect("github oauth provider should exist");
    assert!(provider.enabled);
    assert_eq!(provider.client_id, "Ov23liLabsteadTest");
    assert!(provider.is_ready());

    // Raw client secret must NEVER appear in the /settings Inertia response or raw DB column.
    let settings_resp = app.get("/settings").acting_as(&admin).await;
    settings_resp.assert_ok().assert_dont_see(secret);

    let raw_secret: Option<String> = laravel::db::table("oauth_providers")
        .filter(laravel::db::col("id").eq(provider.id))
        .value("client_secret_encrypted")
        .await?;
    let raw_secret = raw_secret.expect("ciphertext stored");
    assert_ne!(raw_secret, secret);

    Ok(())
}

#[laravel::test]
async fn admin_can_attach_detach_and_sign_in_with_google_and_github(app: Application) -> laravel::Result<()> {
    let admin = User::factory().create().await?;
    OAuthProvider::factory().create().await?;
    OAuthProvider::factory().github().create().await?;

    // 1. Authenticated admin attaches Google and GitHub accounts.
    let social_fake = social::fake()
        .with(
            Provider::GOOGLE,
            social::User::fake("google-sub-1")
                .name("Homelab Admin")
                .verified_email("admin@gmail.com"),
        )
        .with(
            Provider::GITHUB,
            social::User::fake("gh-id-42")
                .name("Homelab Admin")
                .verified_email("serg@github.example"),
        );

    app.get("/auth/google/redirect")
        .acting_as(&admin)
        .await
        .assert_redirect();
    social_fake.assert_redirected(Provider::GOOGLE);

    app.get("/auth/google/callback")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/account");

    app.get("/auth/github/callback")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/account");

    assert_eq!(UserSocialAccount::query().count().await?, 2);

    // 2. Guest signs in with linked Google account.
    let login_resp = app.get("/auth/google/callback").await;
    login_resp.assert_redirect_to("/");
    app.get("/").with_cookies_from(&login_resp).await.assert_ok();

    // 3. Admin detaches GitHub account.
    app.delete("/account/social-accounts/github")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/account");

    assert_eq!(UserSocialAccount::query().count().await?, 1);

    Ok(())
}

#[laravel::test]
async fn cancelled_consent_and_unlinked_accounts_never_create_users(app: Application) -> laravel::Result<()> {
    let _admin = User::factory().create().await?;
    OAuthProvider::factory().create().await?;

    // Denied consent redirects cleanly to /login.
    let denied_fake = social::fake().denied(Provider::GOOGLE);
    app.get("/auth/google/callback").await.assert_redirect_to("/login");
    drop(denied_fake);

    // Unlinked stranger with unknown email is rejected and never creates a user.
    let stranger_fake = social::fake().with(
        Provider::GOOGLE,
        social::User::fake("stranger-999")
            .name("Random Stranger")
            .verified_email("stranger@evil.example"),
    );

    app.get("/auth/google/callback").await.assert_redirect_to("/login");
    drop(stranger_fake);

    assert_eq!(User::query().count().await?, 1);
    assert_eq!(UserSocialAccount::query().count().await?, 0);

    Ok(())
}
