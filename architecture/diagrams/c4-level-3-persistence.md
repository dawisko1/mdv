# C4 Level 3 — Persistence

How a domain reaches storage, and where the engine finally appears.

```mermaid
flowchart TB
  subgraph domains["domains — know nothing of storage"]
    auth["AuthService<br/><i>api domain</i>"]
    workspace["PreferenceService · SessionService<br/><i>workspace domain</i>"]
    contract[["repository contracts<br/><i>AccountRepository · PreferencesRepository</i>"]]
  end

  subgraph db["@xmled/database"]
    repos["repositories<br/><i>AccountRepository · StoredPreferences · StoredSession</i><br/><b>no SQL, no engine</b>"]
    records[["records<br/><i>UserRow · PreferenceRow · SessionRow</i>"]]
    driver[["PersistenceDriver<br/><i>collection · schema · transaction</i>"]]
    sqldrv["SqlDriver<br/><i>the only writer of statements</i>"]
    memdrv["MemoryDriver"]
    migrator["Migrator<br/><i>ledger is a collection</i>"]
  end

  subgraph roots["composition roots — the only namers of engines"]
    apiroot["apps/api/src/persistence.ts"]
    deskroot["apps/desktop/src/main/database.ts"]
    cliroot["database/src/cli.ts"]
  end

  pg[("PostgreSQL")]
  lite[("SQLite")]
  mem[("memory")]

  auth --> contract
  workspace --> contract
  contract -.->|implemented by| repos
  repos --> records
  repos --> driver
  migrator --> driver
  driver -.->|implemented by| sqldrv
  driver -.->|implemented by| memdrv
  apiroot -->|"DB_CLIENT"| driver
  deskroot --> driver
  cliroot --> driver
  sqldrv --> pg
  sqldrv --> lite
  memdrv --> mem
```

## The chain

| Layer       | Knows about                          | Never knows         |
| ----------- | ------------------------------------ | ------------------- |
| application | domain models, repository contracts  | records, drivers    |
| repository  | models ↔ records, `Collection` calls | SQL, engines        |
| records     | field names and value types          | how they are stored |
| driver      | one engine's dialect and client      | domain models       |
| engine      | bytes                                | everything above    |

## Choosing an engine

The composition root registers the drivers a host can supply, and configuration
picks one by name:

```bash
DB_CLIENT=postgres   # the container stack
DB_CLIENT=sqlite     # a single-file deployment, or a developer machine
DB_CLIENT=memory     # a test, a demo, a smoke run in CI
```

Each client library is imported only when its driver is asked for, so a SQLite
deployment never needs the PostgreSQL client installed.

## Why a conformance suite

One suite runs against every driver, and the repository and migration suites
are parameterised the same way. It is what turns "engine-agnostic" from a claim
into a test — and it has already paid: it caught the in-memory driver failing
to roll back a transaction, a defect invisible on SQL.
