# Profile Vault & Auto-Mapper, agentified

A browser-first **Profile Vault & Auto-Mapper** workbench with an integrated AI assistant. It provides a visual, local-first interface for managing profile data and auto-mapping fields with a warm-grounded design palette (indigo, teal, terracotta), live vault telemetry counters, a readiness progress bar, sliding share toggles, and a native `<dialog>` confirmation modal.

The assistant runs in the visitor's browser using the visitor's own LLM API key, reads page/vault state, and executes registered page actions. It uses plain HTML, CSS, and JavaScript modules with no heavy build step required for basic static serving.

## Run locally

From the repository root, run each command in a separate terminal.
The supplied server enables cross-origin reads of public network files.

```sh
node agentic-web/skills/agentify-website/scripts/serve_site.mjs vault_agentified --port 8080
node agentic-web/skills/agentify-website/scripts/serve_site.mjs funder_agentified --port 8081 --open-as localhost
```

Open http://127.0.0.1:8080/ for the vault and http://localhost:8081/ for the funder.
Keep these hostnames exactly as written. Both sites check origins.
The alternate vault copy is in `profile-vault-agent`.

Use synthetic data. The vault stores plaintext in browser storage. Chat and
assistant tool results can go to the configured model provider. The funder
keeps a demo record only in the page or popup that accepted it.
