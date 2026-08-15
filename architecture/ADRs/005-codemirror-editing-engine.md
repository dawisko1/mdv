# ADR 005 [Accepted] - CodeMirror 6 as the Editing Engine

Status: Accepted
Since: 2026-08-14

---

## Proposal

Use CodeMirror 6 for text editing mechanics, and keep every product decision —
what to complete, what to underline, which tags pair — in the editor domain,
adapted to CodeMirror by four small files.

## Purpose

The requirements ask for auto-closing tags, syntax highlighting, closing-tag
highlighting, auto-indentation, auto-closing quotes, document-based completion
and squiggly underlines on bad English. Half of that is generic text-editor
plumbing; the other half is ours.

## Solves

- Generic mechanics (selection, undo, indentation, search, virtual scrolling,
  accessibility) come for free and are battle-tested.
- Product behaviour stays in plain TypeScript, unit tested without a DOM.
- Swapping the engine means rewriting `src/codemirror/*`, roughly 250 lines.

## Considered & Rejected

- **Monaco** — rejected: much heavier, awkward to bundle in several hosts and
  markedly worse on mobile, which phase 3 needs.
- **`contenteditable` written from scratch** — rejected: selection handling and
  IME support alone would outweigh the whole rest of the product.
- **Ace** — rejected: older extension model, weaker TypeScript story.
- **CodeMirror's own schema completion (`completeFromSchema`)** — rejected: it
  needs a declared schema, and the requirement is completion learned from the
  documents themselves.

## Choice

CodeMirror 6 with `@codemirror/lang-xml` for the grammar, `closeBrackets` for
quotes, `autoCloseTags` for tags, `indentOnInput` for indentation, and three
adapters over the domain:

| Adapter             | Domain service                       |
| ------------------- | ------------------------------------ |
| `completion-source` | `CompletionService`                  |
| `lint-source`       | `DiagnosticService` (XML + language) |
| `matching-tag`      | `TagMatcher`                         |

## How

`buildEditorExtensions()` assembles the extension list from the user's
preferences and the facade. The `useCodeMirror` hook owns every imperative
call, so `EditorSurface` is a `<div>` with a ref — no editor logic reaches the
component tree.

## Impact

- The workbench depends on the CodeMirror packages; the domains do not.
- Lint runs on a 400 ms debounce over the whole document. Documents beyond a
  few megabytes would need incremental analysis, which the tolerant parser is
  already shaped for.
- The custom matching-tag plugin re-parses on every selection change; the
  facade's tree cache makes that a map lookup in practice.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 004, ADR 008 |
