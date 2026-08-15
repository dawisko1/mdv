# ADR 015 [Accepted] - Capability Modules Inside a Domain

Status: Accepted
Since: 2026-08-15

---

## Proposal

When a domain grows past what one facade can carry, package each further
capability as a **module** that mounts itself into the facade at boot, and let
consumers resolve it by token — instead of adding a method to the facade for
every feature.

## Purpose

`WorkspaceFacade` already carried tabs, panels, commands, preferences, files
and the return point. Drag-and-drop placement and multi-tab synchronisation
would have taken it past thirty methods, which is the shape of a god object:
everything depends on it, nothing can be tested in isolation, and every feature
edits the same file.

The rule is general. A facade is the entry point to a domain, not a container
for everything the domain can do.

## Solves

- A capability is a folder: model, service, tests, and the module that mounts
  it. Adding one touches no existing file except the default module list.
- The facade stops growing: it gained `mount`, `capability` and `hasCapability`
  and needs nothing further, whatever arrives next.
- A host can install a subset — a read-only viewer mounts no placement module —
  without a build flag or a fork.
- Complexity moves from static code into runtime composition, which is the same
  trade the container already makes for the application as a whole (ADR 002).

## Considered & Rejected

- **More facade methods** — rejected: it is the status quo that prompted this,
  and it makes every feature a merge conflict on one file.
- **Several facades per domain** (`WorkspaceLayoutFacade`, `WorkspaceSyncFacade`)
  — rejected: consumers would have to know which facade owns what, and the
  split would be static again.
- **A capability per container binding** — rejected: the capabilities need the
  domain's internals (the store, the opener), which the container must not
  expose to other domains. Mounting keeps those internals inside the domain.
- **Event bus between capabilities** — rejected as indirection: modules receive
  a context with exactly what they may touch, which is easier to follow than a
  message going somewhere unnamed.

## Choice

```ts
export interface WorkspaceModule<T> {
  readonly name: string
  readonly capability: Token<T>
  create(context: WorkspaceContext): T
}
```

`WorkspaceContext` carries the internals a module may couple to — the store,
the shared document opener, the saved-document stream, and a way to ask for the
return point to be persisted. Tight coupling _within_ the domain is fine; that
is what the boundary is for. Reaching another domain still requires a contract
and the container.

## How

```ts
// provider: the composition decides which capabilities exist
for (const module of options.modules ?? defaultWorkspaceModules) {
  facade.mount(module)
}

// consumer: resolves by token, and fails loudly when the module is absent
const placement = workspace.capability(WorkspaceCapabilities.Placement)
```

The workbench wraps that in `useWorkspaceCapability(token)`, so a view reads
exactly like it did when the method lived on the facade.

## Impact

- Resolution moves to runtime, so a missing module is an error at first use
  rather than at compile time. `CapabilityNotMountedError` names the module to
  mount, and `hasCapability` lets a view degrade instead of throwing.
- The default module list is the honest description of the product; a host that
  overrides it takes responsibility for what it leaves out.
- Applies to any domain that outgrows its facade. The editor domain has not,
  and should not be split until it does — this is a remedy, not a starting
  layout.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 002, ADR 003 |
