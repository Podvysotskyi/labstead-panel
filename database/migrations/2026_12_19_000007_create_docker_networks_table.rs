use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("docker_networks", |table| {
            table.uuid("id").primary();
            table
                .foreign_uuid("server_id")
                .references("servers")
                .cascade_on_delete();
            table.string("name");
            table.string("driver").default("bridge");
            table.string("subnet").nullable();
            table.string("gateway").nullable();
            table.boolean("is_internal").default(false);
            table.boolean("is_attachable").default(true);
            table.timestamps();

            table.unique(["server_id", "name"]);
            table.index(["server_id"]);
        })
        .await
}
