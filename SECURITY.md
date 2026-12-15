# Security

## Reporting

This is a personal project with no dedicated security contact. Please open a private report via GitHub (Security → Report a vulnerability) if available, or contact the maintainer through the repository owner profile. Do not post exploit details publicly before a fix exists.

## Posture (accurate to the shipped code)

- **Anonymous product flow:** catalog, quiz, and guest recommendations require no account or token. Legacy Bearer-protected helpers (`/users/*`, rating endpoints) remain mounted for compatibility but are unused by the frontend.
- **Secrets:** `DATABASE_URL` lives only in Render's env vars; deploy credentials (`RENDER_DEPLOY_HOOK_URL`, `RENDER_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) live only in GitHub Actions secrets. Placeholders only in the repo (`docs/configuration.md`).
- **Gated deploys:** the `Production` GitHub Environment requires reviewer approval; the Render/Cloudflare jobs only run on `push` to `main` for the exact validated SHA. See [DEPLOYMENT.md](DEPLOYMENT.md#gated-cicd-pipeline-github-actions).
- **Known residual (tracked, not yet fixed):** production `feature_based` ordering is set-iteration/hash-order dependent (CI pins `PYTHONHASHSEED=0` for tests only). This is a determinism issue, not an auth bypass. Deferred hardening items (SEC-01..03) are tracked in `.planning/REQUIREMENTS.md` future requirements.
