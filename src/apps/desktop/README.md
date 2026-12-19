# Desktop app

Electron shell hosting `@mdv/workbench`.

The Electron layer is deliberately thin:

| Process  | Responsibility                                                           |
| -------- | ------------------------------------------------------------------------ |
| main     | window lifecycle, SQLite (preferences + return point), file access, IPC  |
| preload  | exposes `window.mdv`, the only surface the renderer sees               |
| renderer | builds the container from `@mdv/app-config` and mounts `<Workbench />` |

No product behaviour lives in `src/main` or `src/preload`: swapping Electron
for another shell means writing another `bootstrap.ts`.

## The native SQLite binding

`better-sqlite3` is a native module, so it has to match the ABI of whatever
loads it. `npm install` builds it for your Node; Electron needs its own build.
The `postinstall` script of this workspace fetches that build
(`scripts/rebuild-native.mjs`), and `npm run rebuild --workspace=@mdv/desktop`
redoes it after an Electron upgrade.

One consequence: once the binding is built for Electron, the Node-based
`npm run db:migrate` CLI can no longer load it. That is harmless for the
desktop app, which migrates itself at start-up; the CLI is there for the
server database.

## Commands

```bash
npm run dev --workspace=@mdv/desktop
```

```bash
npm run build --workspace=@mdv/desktop
```

Builds land in `dist/builds/desktop/<version>/`.
