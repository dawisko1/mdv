# Adding a storage driver

A driver is how a platform answers the storage domain's intents. Writing one is
the whole of what it takes to run MDV against a new place files can live —
a cloud drive, an object store, a phone's document provider.

## The contract

Implement `StorageDriver` from `@mdv/storage/abstractions`: `list`, `read`,
`write`, `createFolder`, `remove`, `move`, `exists`, and optionally `browse`.
Put it in `src/packages/storage-drivers/src`.

Two things matter more than the methods:

- **Report your capabilities honestly.** A storage that cannot delete says
  `remove: false`, and the workbench stops offering delete. Claiming a
  capability you do not have turns a hidden menu item into a runtime error.
- **Make `move` atomic if you can.** The domain asks for one operation. A
  driver that fakes it with read-write-delete should say so in its TSDoc,
  because a failure halfway through leaves two copies.

## Where it goes

| The driver needs… | Entry point                   |
| ----------------- | ----------------------------- |
| nothing but fetch | `src/index.ts` (browser safe) |
| Node built-ins    | `src/node.ts`                 |

ESLint fails the build if anything reachable from the main entry imports
`node:*`. That rule exists because a Node import in a shared package broke the
Storybook bundle once already (ADR 014).

## Mounting it

A host binds one driver and nothing else changes:

```ts
await createApplicationContainer({
  workspaceRoot,
  storage: new MyStorageDriver(…),
  preferences,
  sessions,
})
```

`config` binds `StorageTokens.Facade` over it, and binds the narrow
`FileSystemPort` — what the editor, the index and the file tree read through —
over the facade. Nothing above the driver is aware of the change.

## Testing it

Drive it through the facade, not directly: the rules the domain enforces are
part of the behaviour you care about. `storage-service.test.ts` is the pattern —
a `MemoryStorageDriver`, a real `Logger` over a `MemoryLogDriver`, and
assertions about what the driver holds afterwards.

## What a driver must not do

- Decide whether a name is legal. That is `NodeService`, and it is shared.
- Throw for an expected answer. "Already exists" is a refusal the domain
  produces after asking `exists`; a driver throws only when something genuinely
  went wrong.
- Know about documents, tabs, or Markdown. It moves nodes.
