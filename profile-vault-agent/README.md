# Profile Vault & Auto-Mapper, agentified

A browser-first **Profile Vault & Auto-Mapper** workbench with an integrated AI assistant. It provides a visual, local-first interface for managing profile data and auto-mapping fields with a warm-grounded design palette (indigo, teal, terracotta), live vault telemetry counters, a readiness progress bar, sliding share toggles, and a native `<dialog>` confirmation modal.

The assistant runs in the visitor's browser using the visitor's own LLM API key, reads page/vault state, and executes registered page actions. It uses plain HTML, CSS, and JavaScript modules with no heavy build step required for basic static serving.

## Run Locally

Serve the `profile-vault-agent` directory over HTTP rather than opening `index.html` directly via `file://` (browsers restrict ES modules and certain browser APIs on `file://` origins):

```powershell
# Using Python (from inside profile-vault-agent)
python -m http.server 8080