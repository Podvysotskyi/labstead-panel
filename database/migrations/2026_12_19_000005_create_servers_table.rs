use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("servers", |table| {
            table.uuid("id").primary();
            table.string("name").unique();
            table.text("description").nullable();
            table.string("hostname").nullable();
            table.string("ip_address").nullable();
            table.integer("ssh_port").default(22);
            table.string("ssh_user").default("root");
            table.foreign_uuid("ssh_key_id").nullable().references("ssh_keys").null_on_delete();
            table.string("token_hash").unique();
            table.string("token_prefix");
            table.string("status").default("pending");
            table.string("agent_version").nullable();
            table.string("os_name").nullable();
            table.string("kernel_version").nullable();
            table.string("arch").nullable();
            table.integer("cpu_cores").nullable();
            table.big_integer("total_memory_bytes").nullable();
            table.string("docker_version").nullable();
            table.timestamp("last_seen_at").nullable();
            table.json("latest_metrics_json").nullable();
            table.json("host_vars_json").default("{}");
            table.boolean("traefik_enabled").default(true);
            table.json("traefik_config_json").nullable();
            table.timestamps();

            table.index(["status"]);
            table.index(["last_seen_at"]);
            table.index(["ssh_key_id"]);
        })
        .await
}
