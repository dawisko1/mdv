# ADR 025 [Accepted] - Profiling Is `measure`, Kept

Status: Accepted
Since: 2026-08-16

---

## Proposal

`PROFILER_ENABLE` turns on collection of every span `Logger.measure` already
produces. Spans go to a `ProfileSink`, and the file sink writes them in Trace
Event Format — the JSON that `chrome://tracing` and Perfetto open directly.

## Purpose

The instrument already times work: `measure` wraps a call, writes a line with a
duration, and throws the timing away. A log line answers "how long did that
take" for a person reading a terminal. It does not answer "where did the time
go" across a boot, a scan and two hundred parses, which is the question anyone
actually has when the product feels slow.

## Solves

- A performance question is answered by opening a file in a tool that already
  exists, rather than by adding temporary logging and reading it by eye.
- Nothing has to be instrumented twice. Every `measure` call in the product —
  boot, storage operations, the corpus scan — is already a span.
- Profiling costs one boolean per measured call when it is off, so the
  instrumentation can stay in the code permanently.

## Considered & Rejected

- **A bespoke line format** — rejected: it would need a bespoke reader. Trace
  Event Format is read by two mature tools and is trivial to emit.
- **Writing each span as it happens** — rejected: a profile is thousands of
  small writes, and the sink would dominate what it is measuring. Spans are
  buffered and flushed.
- **`node:fs` inside the observability package** — rejected: the package must
  stay browser safe. The file sink writes through a `StorageDriver`
  (ADR 024), which also means a browser can profile to a connected storage.
- **A separate profiling API** — rejected: a second way to time things would
  drift from the first, and the interesting spans are the ones already there.

## Choice

```ts
interface ProfileSink {
  readonly name: string
  write(spans: readonly ProfileSpan[]): Promise<void>
}
```

`Logger.measure` offers every span to the profiler unconditionally; a disabled
profiler discards it. The default sink keeps spans in memory, so turning
profiling on never fails for want of somewhere to write. `Logger.flushProfile()`
is what a host calls on the way out — a profile still in a buffer is a profile
nobody reads.

Environment: `PROFILER_ENABLE`, `PROFILER_FILE`, `PROFILER_BUFFER`, read on
access like every other setting (ADR 018).

## How

```
logger.measure('storage.move', …)
        │
        ├─▶ LogDriver     "storage.move completed"  durationMs=1.4
        └─▶ Profiler ─▶ buffer ─▶ ProfileSink ─▶ [ {"ph":"X","dur":1400,…} ]
                                                         │
                                             chrome://tracing, Perfetto
```

The scope becomes the process track and the trace becomes the thread lane, so
one request reads as one horizontal band and each component gets its own row.
The span keeps its `traceId`, which is what lets a slow band in the profile be
matched to the log lines describing it.

## Impact

- `Logger` takes an optional profiler. Nothing else about it changed, and a
  logger built without one behaves exactly as before.
- The file sink rewrites the whole document on each flush rather than
  appending, because the driver contract offers no append and a Trace Event
  array has to be closed to parse. For a development tool measured in thousands
  of spans that is cheaper than the contract it would take to avoid.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-16 | Core team | 1        | ADR 019, ADR 024 |
