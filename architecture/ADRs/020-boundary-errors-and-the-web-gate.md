# ADR 020 [Accepted] - Meaning Survives the Boundary

Status: Accepted
Since: 2026-08-15

---

## Proposal

Every refusal keeps its meaning across the HTTP boundary: the server maps each
refusal to the status that states it and answers one problem shape, the client
turns that into a typed `ApiError`, and the web app gives each state a screen —
signed out, starting, working, broken.

## Purpose

Asking the API for documents without a token produced **500 Internal Server
Error** in the browser. The server knew perfectly well the request was
unauthenticated; the boundary threw that away, so the client could not tell
"sign in" from "the server is broken" — and the web app, having no screen for
either, sat on the word "Starting…" forever.

Two failures, one cause: meaning was lost where the systems meet.

## Solves

- 401 arrives as 401. Wrong credentials, a missing token and an expired token
  are all refusals a client can act on.
- One error shape — `message`, `code`, `traceId` — so a client branches on a
  field instead of parsing a sentence.
- The web app can distinguish "ask for credentials" from "show a failure and
  offer a retry", because the distinction now reaches it.
- A user always sees a screen built from the product's own design tokens, never
  a bare paragraph.

## Considered & Rejected

- **Catching in each controller** — rejected: the mapping would be repeated and
  would drift; the boundary is one place.
- **Returning 200 with an error body** — rejected: it breaks caches, proxies
  and every HTTP-aware tool, and moves the problem into the payload.
- **Letting the client infer meaning from the message text** — rejected as the
  bug in another form.
- **Keeping the raw error message in the response** — rejected: it leaks
  internals. The safe sentence goes to the user, the detail goes to the log
  under the trace the user can quote.
- **Redirecting to a hosted sign-in page** — rejected for now: the product is a
  workbench, and a full-page redirect loses unsaved state.

## Choice

`toProblem(thrown, traceId)` is the single mapping:

| Thrown                    | Status | Code                   |
| ------------------------- | ------ | ---------------------- |
| `UnauthenticatedError`    | 401    | `unauthenticated`      |
| `InvalidCredentialsError` | 401    | `invalid-credentials`  |
| `ForbiddenError`          | 403    | `forbidden`            |
| `RegistrationError`       | 422    | `registration-refused` |
| TSOA `ValidateError`      | 422    | `invalid-request`      |
| anything else             | 500    | `internal-error`       |

`ApiError` carries `status`, `code`, `traceId` and the questions a caller
actually asks: `isUnauthorized`, `isOffline`, `isServerFault`. The client also
stops assuming a failure body is JSON — a proxy answering with HTML used to
surface as a parse error instead of the status.

The web app is a state machine with four screens, all built on `AppScreen`.

## How

```
signed-out → SignInScreen   (sign in or register)
booting    → BootingScreen  (what it is doing)
ready      → Workbench
failed     → FailureScreen  (what failed, the reference, retry / sign out)
```

An expired token during boot is not a breakage: the app clears the session and
returns to the sign-in screen rather than reporting an error nobody can act on.

## Impact

- The API now refuses everything except `/health` and the auth routes without a
  token, so the web app needs an account. That is the intended shape of the
  online product, and the desktop is unaffected — it has no server.
- Tokens live in `sessionStorage`, so they die with the tab. Longer sessions
  need the refresh token flow the API already issues.
- A new refusal type must be added to `toProblem`, or it degrades to 500. The
  boundary test asserts each mapping, so the omission shows up as a failure.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 004, ADR 019 |
