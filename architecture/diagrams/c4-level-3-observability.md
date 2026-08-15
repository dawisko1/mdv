# C4 Level 3 — Observability and the boundary

How a request is followed from a click to a log line, and how a refusal keeps
its meaning on the way back.

```mermaid
flowchart TB
  subgraph web["web app"]
    screen["AppScreen states<br/><i>signed-out · booting · ready · failed</i>"]
    sdkc["HttpClient<br/><i>every failure is an ApiError</i>"]
    weblog["Logger scope=web"]
  end

  subgraph api["api"]
    mw["observeRequests<br/><i>trace in, trace out</i>"]
    routes["generated routes → controllers"]
    auth["expressAuthentication<br/><i>UnauthenticatedError</i>"]
    problem["toProblem<br/><i>refusal → status + code</i>"]
    apilog["Logger scope=api"]
  end

  subgraph obs["@xmled/observability"]
    facade["Logger<br/><i>log · unsafe · measure</i>"]
    driver[["LogDriver"]]
    console["ConsoleLogDriver"]
    json["JsonLogDriver"]
    memory["MemoryLogDriver"]
  end

  screen --> sdkc
  sdkc -->|"x-request-id"| mw
  mw --> routes --> auth
  auth -->|throws| problem
  problem -->|"401 { code, traceId }"| sdkc
  sdkc -->|"ApiError.isUnauthorized"| screen

  weblog --> facade
  apilog --> facade
  mw --> apilog
  problem --> apilog
  facade --> driver
  driver -.-> console
  driver -.-> json
  driver -.-> memory
```

## One request, one trace

```mermaid
sequenceDiagram
  actor User
  participant W as web
  participant A as api
  participant L as log

  User->>W: opens the workspace
  W->>A: GET /documents  (no token)
  A->>L: request refused { status: 401, traceId: t-7 }
  A-->>W: 401 { code: unauthenticated, traceId: t-7 }
  W->>L: session expired, asking for credentials { traceId: t-7 }
  W-->>User: SignInScreen
```

The identifier on the failure screen is the identifier in the log. That is what
turns "it said something went wrong" into a single query.

## Severity

`LOG_SEVERITY` sets the threshold for every host; records below it are dropped
before a driver sees them.

| Level     | What belongs there                                           |
| --------- | ------------------------------------------------------------ |
| `error`   | the system failed at something it was asked to do            |
| `warning` | a refusal, a retry, a degraded path — expected, worth seeing |
| `info`    | notable transitions: listening, booted, signed in            |
| `debug`   | measurements and detail useful only when diagnosing          |

A refused request is a **warning**, not an error: the server did its job by
refusing. Reserving `error` for the server's own faults is what keeps an error
count meaningful.
