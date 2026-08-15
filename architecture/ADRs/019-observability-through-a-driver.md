# ADR 019 [Accepted] - Observability Through a Driver

Status: Accepted
Since: 2026-08-15

---

## Proposal

Add `@xmled/observability`: one semantic instrument — `log`, `unsafe`,
`measure` — resolved from the container, writing structured records to a
`LogDriver` that maps them onto whatever the platform offers. `LOG_SEVERITY`
sets the threshold.

## Purpose

The product had no way to say what it was doing. Failures surfaced as a blank
screen or a generic 500, and the only instrument available was `console.warn`,
which cannot be filtered, correlated or turned off — and which ties whatever
uses it to one platform's console.

Three needs kept recurring, badly reimplemented each time: writing a line,
running something that might throw, and finding out how long something took.

## Solves

- One record shape — severity, scope, trace, structured context — so a log can
  be filtered and grouped rather than read.
- A request can be followed across the boundary: the client sends or receives
  `x-request-id`, the server records everything under it, and a user reporting
  a failure can quote the identifier printed on screen.
- `unsafe` gives failure boundaries one shape instead of scattered `try`/`catch`
  with silent `catch {}` branches.
- `measure` uses the best clock the platform has, provided at the edge.
- Verbosity is configuration, not a code change.

## Considered & Rejected

- **`console` directly** — the status quo: unfilterable, unstructured, and a
  direct coupling to a platform that every package would inherit.
- **pino / winston / bunyan** — rejected as the _interface_: they would put a
  library's API into every package, which is the coupling the container
  exists to prevent. Any of them can be adopted tomorrow as a driver, which is
  the point.
- **OpenTelemetry** — the right answer once there is somewhere to send traces;
  far too much apparatus for a product with no collector. The record already
  carries trace and span identifiers, so an exporter is a driver away.
- **A `debug`-style namespace logger** — rejected: it solves verbosity and
  nothing else, and produces strings rather than records.

## Choice

```ts
interface LogDriver {
  readonly name: string
  write(record: LogRecord): void
}

logger.info('workspace opened', { root, documents: 3 })
logger.unsafe('routes.register', () => register(), { severity: 'warning' })
await logger.measureAsync('api.boot.storage', () => openStorage())
```

Three drivers ship: `ConsoleLogDriver` for a person, `JsonLogDriver` for a
collector, `MemoryLogDriver` for tests and stories. `child(scope)` names the
component, `withTrace()` opens a correlation, and both return a new logger
rather than mutating one.

`unsafe` takes the failure boundary as data: a `fallback` value or a function
of the error, an optional `onFinally`, and `rethrow` when the caller wants the
record _and_ the throw.

## How

The host binds the driver, the time source and the threshold at boot:

```ts
new ObservabilityServiceProvider({ severity: observabilityConfig.severity, scope: 'api', driver })
```

`CoreTokens.Logger` resolves to the same instrument, so the narrow port the
domains already depended on and the full facade are one implementation.

## Impact

- Every host must bind a driver, or accept the console default. A browser
  bundle must not receive the JSON driver's Node sink, which is why the sink is
  injected rather than imported.
- Records are objects. A driver that needs a string formats it; nothing above
  the driver does.
- `measure` writes at `debug`, so timing is free to leave in place and silent
  in production.
- The trace identifier is generated per request or per user action. It is not a
  session identifier and must not be treated as one.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 002, ADR 018 |
