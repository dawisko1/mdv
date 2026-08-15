# tests/

Shared test support only — no test files. Every test lives next to the code it
covers as `*.test.ts(x)` (ADR 010).

## What belongs here

Doubles that **need Node**, and therefore cannot be imported by an app:

| File                              | Why it is here                                  |
| --------------------------------- | ----------------------------------------------- |
| `stubs/node-sqlite-connection.ts` | uses `node:sqlite`, a real engine for SQL tests |
| `stubs/recording-connection.ts`   | records SQL, used by the migration runner tests |

## What does not

The in-memory implementations of the ports — file system, preferences,
sessions, clock, logger, document gateway — plus the sample workspace live in
`src/packages/fakes` (`@xmled/fakes`).

They were moved out after a `node:sqlite` import in this folder broke the
Storybook build: an app that imports test support inherits everything it grows
later. Apps import `@xmled/fakes`; this entry point re-exports it, so a test
still needs a single import.
