use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("app_settings", |table| {
            table.string("key").primary();
            table.text("value");
            table.timestamp("updated_at");
        })
        .await
}
