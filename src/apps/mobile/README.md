# Mobile app

Phase 3 of the roadmap. Not yet a running application.

What exists today is `src/bootstrap.ts`: the seam a React Native (or Capacitor)
shell plugs into. It takes the platform's storage implementations and returns a
booted container, exactly like the desktop renderer does.

What phase 3 has to add:

- A React Native project (or Capacitor wrapper) with its own entry point.
- Implementations of `FileSystemPort`, `PreferencesRepository` and
  `SessionRepository` over the platform's storage, or over `@xmled/sdk`.
- Touch-first views. `@xmled/workbench` targets a pointer and a keyboard; the
  domains and their facades are what mobile reuses, not the desktop layout.

No dependency is installed for this workspace yet, so a root `npm install`
stays fast.
