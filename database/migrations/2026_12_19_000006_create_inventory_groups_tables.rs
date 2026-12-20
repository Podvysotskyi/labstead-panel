use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("inventory_groups", |table| {
            table.uuid("id").primary();
            table.string("name").unique();
            table.text("description").nullable();
            table.json("group_vars_json").default("{}");
            table.timestamps();
        })
        .await?;

    tx.schema()
        .create("inventory_group_server", |table| {
            table.foreign_uuid("server_id").constrained().cascade_on_delete();
            table.foreign_uuid("inventory_group_id").constrained().cascade_on_delete();

            table.primary(["server_id", "inventory_group_id"]);
            table.index(["inventory_group_id"]);
        })
        .await
}
