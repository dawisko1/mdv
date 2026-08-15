# Web app

Browser host of the workbench. Phase 2 of the roadmap.

It exists to prove the decoupling claimed in ADR 004: the whole difference
between this app and the desktop one is `src/adapters/http-adapters.ts`, where
the same ports are implemented over the API instead of over IPC.

```bash
npm run dev --workspace=@xmled/web
```

Requires the API to be running; see `src/apps/api`.
