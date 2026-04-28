# hello-prebuilt

Tiny Bun.serve app used by `.github/workflows/smoke-deploy-prebuilt.yml` to
smoke-test the action in **pre-built mode** — the workflow builds the app via
`bun build` and hands the resulting `dist/` directory to the action via
`artifact-path`. Mirrors the workflow you'd use for any framework that produces
its own build output.

Run locally:

```bash
bun install
bun run build
bun run start
```
