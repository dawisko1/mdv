# ADR 026 [Accepted] - What to Tell the User Is an Intent

Status: Accepted
Since: 2026-08-16

---

## Proposal

`@xmled/notifications` is the one place the product says what the user should
be told. It publishes intents — a title, a detail, a tone, a code — and holds
no opinion about how any of it is shown. Each edge subscribes and renders in
the way its platform makes sense of; the desktop and the browser share one
consumer that draws toasts in a configurable corner.

## Purpose

Failures were being reported wherever they happened to be caught. A storage
refusal appeared as a strip at the top of the file tree, which is the wrong
place — the user was looking at the folder they dropped onto — and which no
other view could reuse. Every new feature that can fail would have invented its
own strip, in its own corner, with its own wording.

## Solves

- One call reports something, and every host shows it in the way that suits it.
- A message is written once. A phone showing a system notification and a window
  showing a toast subscribe to the same centre.
- The corner is a setting rather than a constant, because the right one depends
  on the display, the hand, and whether the host has a title bar of its own.
- A report carries the same `code` as the log line describing it (ADR 025), so
  a user quoting "STORAGE" can be matched to the record.

## Considered & Rejected

- **A `Callout` in each view** — rejected: that is what this replaces. It puts
  the message where the code is rather than where the user is looking, and
  every view solves it again.
- **A domain** — rejected: there is no business rule here. What to tell the
  user is a decision the caller has already made; this only carries it.
- **Rendering inside the package** — rejected: it would tie a shared package to
  React and to a window, which is exactly the coupling that stops phase 3 from
  reusing it.
- **Expiry inside the package** — rejected: timers belong to whatever is on
  screen, because only that knows when the message was actually in front of
  someone. A background tab should not quietly expire what it never showed.
- **A queue with one message at a time** — rejected as slower to read than a
  short stack, and prone to hiding the newest message behind an old one.

## Choice

```ts
interface NotificationIntent {
  title: string
  detail?: string
  tone?: 'info' | 'success' | 'warning' | 'danger'
  timeoutMs?: number // 0 means "until dismissed"
  code?: string // matches the observability code
}
```

`NotificationCentre` holds what is raised and publishes changes. A `danger`
tone stays up until dismissed, because anything that serious usually needs
acting on; everything else expires. The stack keeps five, dropping the oldest,
so the newest is never buried.

## How

```
storage refuses a move
        │
NotificationCentre.warn('Could not move that', reason, 'STORAGE')
        │
        ├─▶ NotificationHost (workbench)  → ToastStack in the chosen corner
        └─▶ … a phone, a status line, a screen reader — whatever an edge adds
```

`ToastStack` lives in `@xmled/ui` and is purely presentational: items, an edge
and a dismiss callback. `NotificationHost` lives in `@xmled/workbench`, which
is where a component that knows about the container belongs.

`NOTIFY_EDGE` sets the deployment default and `Preferences.notificationEdge`
overrides it per user.

## Impact

- The file explorer lost its inline error strip. Refusals from creating,
  renaming, deleting, moving and opening now go to the centre.
- The workspace gained a `notificationEdge` preference. It is deliberately
  typed as its own string union rather than imported from the notifications
  package: a stored preference outlives the code that reads it, and the two
  should be free to move apart.

## Groundwork for user preferences

The preferences feature already named for a later phase follows the same shape,
and this ADR is where the pattern is set:

- A preferences package publishes the **shape** of a setting — its identity,
  kind, range and default — and the current values, as intents.
- An edge renders them by whatever mechanism suits it: a settings window on the
  desktop, a page in a browser, a native settings screen on a phone.
- The renderer for the desktop and the browser is a shared **organism**, which
  is a component that knows the container. `@xmled/ui` is deliberately atoms and
  molecules; `NotificationHost` is the first organism and currently sits in
  `@xmled/workbench`. When there are enough of them to justify it, they move
  together into their own package, and this is the seam that lets them.
- `notificationEdge` and `edgeThreshold` are the first two settings that will
  be described that way rather than edited through a command.

That descent keeps the option open of replacing Electron or React Native
without rewriting the settings experience — the renderer is the only part that
would change.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-16 | Core team | 1        | ADR 019, ADR 025 |
