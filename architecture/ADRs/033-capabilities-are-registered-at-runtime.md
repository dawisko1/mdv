# ADR 033 [Accepted] - Capabilities Are Registered at Runtime

Status: Accepted
Since: 2026-08-17

---

## Proposal

Every domain, package and application declares what it can be asked to do by
calling `container.capability(...)` during its own registration. The container
holds no list of its own, publishes what it was given through
`container.capabilities()`, and announces its assembly on `container.lifecycle`
— `bound`, `capability-registered`, `provider-registered`, `provider-booted`,
`booted`.

## Purpose

A facade is a good entry point for code and a poor one for anything that has to
_discover_ what the product offers. The methods have different shapes, different
names for the same idea, and nothing marking which are meant to be offered
outward. Anything reaching the product generically — an agent, a script, a
future extension host — would otherwise need a hand-written list of what exists,
kept somewhere central, and wrong the moment a domain is added or left out.

## Solves

- The agent reaches the product without naming a single tool.
- A host that does not install a domain offers none of its intents, with nothing
  edited anywhere for that to be true.
- "What can this application do?" is answerable at runtime, by asking.
- Anything that only makes sense once the whole product is present has a moment
  to wait for.

## Considered & Rejected

- **A central manifest of intents.** One file naming every capability of every
  domain: the exact coupling the container exists to remove, and stale the first
  time a domain ships without updating it.
- **Reflecting over the facades.** Free to write and impossible to trust — a
  method is not documentation, an internal helper looks identical to an offered
  intent, and renaming a private method would change the product's public
  surface.
- **Putting lifecycle on the event bus.** The bus is built _from_ the container,
  so it cannot report the container's own assembly. The container carries its
  own observable and the configuration layer bridges the two, which leaves one
  way to listen for everyone downstream.

## Choice

A `Capability` is an identifier, a one-line summary, a described input list, a
`mutates` flag, and an `invoke`. Deliberately not a schema dialect: the point is
that a caller who has never heard of the domain can read it, and JSON Schema is
a worse answer to that than four fields.

`mutates` is stated by the owner of the intent because only the owner knows, and
a caller deciding what it may do unattended needs to tell reading from writing.

## How

`register` declares the capabilities; each `invoke` resolves its facade when it
runs, so declaring costs no construction. `installProviders` announces each
provider and finally `booted`. `ContainerLifecycleServiceProvider` republishes
`capability-registered` and `booted` onto the event bus (ADR 027).

The agent domain reads the container rather than holding a list, so a capability
registered after a conversation began is simply there the next time it looks.
`SkillCatalogue` decides which are shown and permitted — a policy decision that
belongs to the agent, not to the domain that owns the intent.

## Impact

- `Container` gains `capabilities()` and `lifecycle`; `MutableContainer` gains
  `capability()` and `announce()`.
- A capability's inputs arrive as `unknown` — the caller may be a model — so
  `asText`, `asNumber` and `asFlag` narrow them at the boundary.
- A scope inherits its parent's capabilities and may shadow one by identifier;
  its announcements reach the root, so one listener hears the whole application.
- Adding an intent to the agent's reach is now a matter of registering it in the
  domain that owns it. Nothing else is edited, and nothing else may be.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-17 | claude | 1        | ADR 024, ADR 027 |
