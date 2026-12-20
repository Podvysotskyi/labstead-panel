# Labstead Panel (`labstead-panel`)

The self-hosted **Labstead** web control plane built with **Laravel for Rust** (`laravel-rust` v0.4), **SQLite**, **Laravel Reverb**, and **Inertia v3 + React 19 + TypeScript + Tailwind v4 + shadcn/ui**.

## Development

```bash
# Run SQLite migrations
laravel migrate

# Start server, queue worker, Reverb, and Vite concurrently
npm run dev

# Rust verification
cargo fmt --all --check && cargo clippy --all-targets -- -D warnings && cargo test

# Frontend verification
npm run types:check && npm run check && npm run build
```

See the root Labstead repository (`docs/`) for the architecture, schema, wire protocol contract, and phased roadmap.
