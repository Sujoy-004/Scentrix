# Contributing

## Workflow

1. Branch from `main` (`phase/04-...` style branch names are used for GSD phase work). Keep changes scoped to the owning layer.
2. Never edit production directly: PRs validate only; pushes to `main` deploy through `.github/workflows/ci-cd.yml` behind the `Production` environment approval gate (see [DEPLOYMENT.md](DEPLOYMENT.md)).
3. Run the relevant suites before pushing — see [docs/testing.md](docs/testing.md). Backend: `pip install -e ".[dev]"` then `python -m pytest tests -q` (use `PYTHONHASHSEED=0` locally to reproduce CI). Frontend: `npm run lint`, `npm run type-check`, `npm run test:e2e:functional`.
4. Update the one doc that owns the topic you touched (index: [docs/README.md](docs/README.md)) — do not duplicate facts across guides.

## Invariants to preserve

- Fragrance IDs are canonical `frag_…` strings; ratings are directional (`(rating − 5)/5`); a submitted quiz always routes to Cold; every recommendation state falls back to popularity; no torch at serving time. Details: [docs/architecture.md](docs/architecture.md) and [docs/development.md](docs/development.md).
- Version pins are deliberate: Python `3.11.18` (`render.yaml`/CI), `next` 16.3.8 + `@opennextjs/cloudflare` 1.20.9. Do not bump blindly — see [DEPLOYMENT.md](DEPLOYMENT.md#the-nextjs-version-is-pinned-on-purpose).

## Secrets

Never commit real credentials. Production values live in Render env vars and GitHub Actions secrets only; see [docs/configuration.md](docs/configuration.md).
