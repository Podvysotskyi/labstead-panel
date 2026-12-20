use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("oauth_providers", |table| {
            table.uuid("id").primary();
            table.string("provider").unique();
            table.boolean("enabled").default(false);
            table.string("client_id").default("");
            table.text("client_secret_encrypted").nullable();
            table.timestamps();
        })
        .await
}
