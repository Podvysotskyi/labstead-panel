use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("ssh_keys", |table| {
            table.uuid("id").primary();
            table.string("name").unique();
            table.text("private_key_encrypted");
            table.text("public_key");
            table.text("passphrase_encrypted").nullable();
            table.string("fingerprint");
            table.timestamps();
        })
        .await
}
