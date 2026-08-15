# ADR 002 [Accepted] - Inversion of Control Container

Status: Accepted
Since: 2026-08-14

---

## Proposal

Introduce a first-party IoC container (`@xmled/ioc`) in which every abstraction
is named by a typed `Token`, and make `src/config/container.ts` the single
source of truth mapping tokens to implementations.

## Purpose

The non-functional requirements demand that concrete classes never reference
other concrete classes, and that services receive their collaborators instead of
constructing them. That needs one place where the wiring lives.

## Solves

- Constructor injection everywhere, with no service locator leaking into
  services.
- One readable answer to "which implementation fulfils this abstraction?".
- Hosts differ by bindings only: the desktop binds SQLite repositories, tests
  bind in-memory ones, and nothing above the binding changes.
- Optional domains: the link viewer overrides the editor's reference index, and
  the editor never learns of it.

## Considered & Rejected

- **InversifyJS / tsyringe** — rejected: both lean on decorators and
  `reflect-metadata`, which forces experimental compiler flags and a runtime
  shim into every bundle, including the mobile one.
- **Manual composition root without a container** — rejected: scoping,
  singleton caching and cycle detection would be rewritten in each host.
- **React context as the injection mechanism** — rejected: it would make the
  domains depend on React, breaking ADR 004.

## Choice

A ~150 line container: `bind` (transient), `singleton`, `value`, `createScope`,
cycle detection, and a `Registry<T>` for "all implementations of X". Providers
(`ServiceProvider`) own registration; `installProviders` registers them all,
then boots them all.

## How

- Each domain publishes a `*Tokens` object and a `*ServiceProvider`.
- A provider is the only file allowed to name a concrete class of its domain.
- `createApplicationContainer(runtime)` binds the host boundaries
  (`FileSystemPort`, repositories, clock, logger), then installs the providers.
- Factories are injected as `Factory<T>` so the container never depends on a
  constructor signature it should not know.

## Impact

- Registration is explicit: adding a service means editing its provider. That is
  the cost of not using decorators, and it keeps the wiring greppable.
- Tokens are symbols, so a duplicate registration silently wins; providers are
  ordered so the later one is the intended override (link viewer over editor).
- The container is synchronous; asynchronous set-up belongs in `boot`.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 003, ADR 004 |
