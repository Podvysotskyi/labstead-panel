use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("user_social_accounts", |table| {
            table.uuid("id").primary();
            table.foreign_uuid("user_id").constrained().cascade_on_delete();
            table.string("provider");
            table.string("provider_id");
            table.string("email").nullable();
            table.string("nickname").nullable();
            table.text("avatar_url").nullable();
            table.timestamps();

            table.index(["user_id"]);
            table.unique(["provider", "provider_id"]);
            table.unique(["user_id", "provider"]);
        })
        .await
}
