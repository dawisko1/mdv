# C4 Level 1 — System Context

Who uses MDV and what it touches.

```mermaid
flowchart TB
  author["Author<br/><i>writes and links Markdown notes</i>"]
  reviewer["Reviewer<br/><i>reads and comments, phase 2</i>"]

  subgraph product["MDV"]
    system["Markdown editor and note graph<br/><i>desktop; web and mobile scaffolded</i>"]
  end

  files[("Workspace folder<br/><i>plain .md files on disk</i>")]
  local[("Local database<br/><i>SQLite: preferences, return point</i>")]
  server[("Server database<br/><i>PostgreSQL: accounts, documents</i>")]

  author -->|"edits documents, follows links"| system
  reviewer -->|"opens shared documents, phase 2"| system
  system -->|"reads and writes"| files
  system -->|"stores settings and the return point"| local
  system -->|"authenticates and syncs, phase 2"| server
```

## Notes

- The workspace folder is the source of truth for content. The databases hold
  state _about_ the work, never the work itself — see ADR 007.
- Phase 1 is the desktop application alone: the server appears in phase 2.
