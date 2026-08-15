# Deployment — the online stack

How the containers of `docker-compose.yml` relate at run time, and what each
image actually contains.

```mermaid
flowchart TB
  browser["Browser<br/><i>one origin: http://localhost:8080</i>"]

  subgraph host["Docker host — network: xmled"]
    subgraph webc["web · nginx:1.27-alpine"]
      static["static bundle<br/><i>dist/builds/web/0.1.0</i>"]
      proxy["/api/ → api:4000<br/><i>prefix stripped</i>"]
    end

    subgraph apic["api · node:22-alpine"]
      bundle["server.js<br/><i>one esbuild bundle, no node_modules</i>"]
      probe["/health<br/><i>queries the database</i>"]
    end

    subgraph pg["postgres · postgres:16-alpine"]
      tables[("users · preferences<br/>sessions · documents<br/>migrations")]
    end

    volume[("postgres-data<br/><i>named volume</i>")]
  end

  browser -->|"GET /"| static
  browser -->|"POST /api/auth/login"| proxy
  proxy -->|"POST /auth/login"| bundle
  bundle -->|"SQL over pg pool"| tables
  probe -.->|"SELECT 1"| tables
  tables --- volume
```

## Start-up order

```mermaid
sequenceDiagram
  participant C as docker compose
  participant P as postgres
  participant A as api
  participant W as web

  C->>P: start
  P-->>C: pg_isready → healthy
  C->>A: start (depends_on postgres healthy)
  A->>P: SELECT 1, retried up to 30 times
  A->>P: Migrator.up() — creates any missing table
  A-->>C: /health → 200 → healthy
  C->>W: start (depends_on api healthy)
```

The API retries its first connection because a container can be scheduled
before the database finishes recovery, and it applies migrations on every boot
because they are idempotent — an upgraded image never meets an old schema.

## What each image carries

| Image      | Contains                                | Deliberately absent              |
| ---------- | --------------------------------------- | -------------------------------- |
| `api`      | one bundled `server.js`                 | node_modules, renderer, Electron |
| `web`      | the static workbench bundle, nginx conf | any server code                  |
| `postgres` | the official image and a named volume   | application code                 |

## Continuous integration

The same three files serve CI: build the images, bring the stack up, wait for
`api` to report healthy, run the checks against it, tear down.

```bash
docker compose up --build --wait
```

`--wait` returns only once every health check passes, so a pipeline needs no
sleep loop.
