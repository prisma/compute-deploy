# hello-bun

Tiny Bun.serve app used by `.github/workflows/smoke-deploy-default.yml` to
smoke-test the action in **default mode** — no pre-build, the action installs
dependencies and runs the deploy SDK end-to-end.

Run locally:

```bash
bun server.ts
```
