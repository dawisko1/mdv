# ADR 027 [Accepted] - Three Lanes: Dependency, Intent, Event

Status: Accepted
Since: 2026-08-16

---

## Proposal

The product communicates in exactly three ways, and which one applies is
decided by what the caller needs back:

| Lane           | Mechanism             | The caller needs…                 |
| -------------- | --------------------- | --------------------------------- |
| **Dependency** | container token       | a collaborator, to use now        |
| **Intent**     | facade call, also IoC | something done, and the outcome   |
| **Event**      | `EventBus`            | nothing — it is announcing a fact |

`@xmled/events` adds the third. A publisher announces that something happened;
whoever cares subscribes; neither learns of the other.

## Purpose

The graph was stale, and the reason was structural rather than a missing call.
Adding a file, renaming one, saving a new `<reference>` — none of it reached
the link index, because nothing had been told to tell it. Every cross-cutting
reaction was a line in `container.ts` pairing one component to another, so a
new reaction meant editing the composition root, and a component that reacted
to five things needed five references it had no other use for.

The file explorer holding the notification centre is the same smell: a file
tree does not need a notification centre, it needs to say that something went
wrong.

## Solves

- The graph, the index and anything added later react to a workspace change by
  subscribing in their own provider, not by being wired in `container.ts`.
- A component announces without acquiring a dependency it does not otherwise
  use.
- The number of pairings stops being the thing that grows: `container.ts` gains
  no line when a fifth listener appears.

## Considered & Rejected

- **Leaving it as observables wired in `container.ts`** — rejected. It works,
  and it is where this started; the cost is that every pairing is a line in the
  one file everything already touches, and the composition root becomes a
  changelog of features rather than a map of the product.
- **A general pub/sub with string topics** — rejected: the classic way to make
  "who handles this?" unanswerable. Events are declared, typed, and listed in
  one catalogue.
- **Letting events carry a reply, or be awaited** — rejected outright. That is
  a command wearing an event's clothes, and it reintroduces the coupling the
  lane exists to remove. `publish` returns `void`.
- **Replacing intents with events** — rejected. Creating a file must report
  whether it worked; that is a facade call and stays one. An event announces
  what already happened.
- **Asynchronous delivery** — rejected for now: synchronous, ordered delivery
  means a test publishes and asserts on the next line, and nothing needs a
  scheduler to reason about.

## Choice

```ts
const Events = {
  NodeCreated: eventType<{ node: AnnouncedNode }>('storage.node.created'),
  DocumentSaved: eventType<{ documentId: string; path: string; content: string }>(
    'workspace.document.saved',
  ),
} as const

bus.publish(Events.NodeCreated, { node })
bus.subscribe(Events.NodeCreated, ({ node }) => …)
```

The constraints are the design:

- **Past tense, always.** `storage.node.created`, never `storage.create.node`.
  A name in the imperative is a command and belongs in the container.
- **No subscriber is load-bearing.** If nobody listens, the publisher is still
  correct. A feature that only works because something subscribed belongs in
  the other lane.
- **A failed subscriber is contained**, recorded through the instrument, and
  the remaining subscribers still run. A bystander cannot break the speaker.
- **One catalogue.** Publisher and subscriber never meet, so they need
  somewhere neutral to agree; scattered declarations are how a bus becomes
  impossible to follow.
- **`subscriberCount`** exists because "who is listening" is the question a bus
  makes hard to answer, and it is worth being able to ask.

## How

```
storage.create()                    ← intent: the caller wants the outcome
      │
      ├─ returns Result<StorageNode, StorageRefusal>
      └─ publishes storage.node.created           ← event: a fact
                   │
                   ├─▶ link-viewer  → re-index, graph redraws
                   ├─▶ indexer      → vocabulary learns the new document
                   └─▶ (nobody else, and that is fine)
```

Each subscriber registers in **its own** provider. The link viewer states that
it follows the workspace; nothing has to be told to tell it.

## Impact

- The graph is current. That was the requirement; the lane is what made it a
  three-line subscription instead of a chain of wiring.
- `container.ts` lost its `saved` subscription and gained no replacement.
- The storage domain takes an `EventBus`. That is a dependency, honestly — the
  lane removes coupling to _consumers_, not to the medium, exactly as
  depending on the logger does.
- One risk accepted: a reaction is now findable by searching the catalogue name
  rather than by following a call. That is the trade the lane makes, and the
  reason the constraints above are not optional.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-16 | Core team | 1        | ADR 002, ADR 024, ADR 026 |
