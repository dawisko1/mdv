# ADR 022 [Accepted] - Corrections and Structural Edits Are Domain Decisions

Status: Accepted
Since: 2026-08-15

---

## Proposal

Every assisted edit — fix all, folding, closing a tag with a slash — is decided
by the editing domain and merely _applied_ by CodeMirror. The domain returns
ranges and text; the view turns them into one transaction.

## Purpose

CodeMirror can fold, and it could be taught to close a tag. Letting it decide
means two answers to the same question: its grammar's idea of where an element
ends, and the tolerant tree that the outline, the tag highlighting, and the
diagnostics already use. They disagree exactly where it matters — in a document
being typed. One authority is worth more than a shorter extension list.

## Solves

- Folding, tag matching, the outline, and the diagnostics all read the same
  tree, so a half-typed document behaves consistently.
- "What may be corrected automatically" is a rule with a unit test, not a
  condition inside a click handler.
- The rules survive the view. Replacing CodeMirror rewrites the three files in
  `packages/workbench/src/codemirror` and touches no rule.

## Considered & Rejected

- **`@codemirror/lang-xml` folding** — rejected: a second, disagreeing notion of
  where an element ends.
- **Fixing everything a diagnostic reports** — rejected: a reference pointing at
  a missing document has no correct answer, and picking the nearest match would
  silently rewrite the document graph. Only a diagnostic that carries a
  replacement is applied, and link diagnostics never carry one.
- **Applying fixes one transaction each** — rejected: N undo steps for one
  click, and every fix after the first computed against stale offsets.
- **Handling the slash in a `keymap` entry** — rejected: it is text input, not a
  command, and a keymap would fire inside attribute values too.

## Choice

```ts
interface FixOutcome {
  content: string
  applied: readonly QuickFix[]
  unfixable: number // reported, and left to the author
}

interface SelfCloseEdit {
  insert: string
  caret: number
  removals: readonly TextRange[]
}

EditorFacade.fixAll(documentId, source): FixOutcome
EditorFacade.foldableAt(source, lineStart, lineEnd): TextRange | null
EditorFacade.selfClose(source, offset): SelfCloseEdit | null
```

Fixes are applied from the end of the document backwards so earlier ranges keep
their offsets, and overlapping fixes are dropped rather than stacked.

`selfClose` returns `null` — a slash is just a slash — inside an attribute
value, in the middle of an attribute list, and whenever the element holds
content that collapsing it would delete.

## How

```
toolbar ✓ / Shift-Alt-P → WorkspaceFacade.fixAll → gateway → EditorFacade.fixAll
                                                                   │
                                             corrected buffer  ◄───┘

type "/"  → inputHandler → EditorFacade.selfClose → one transaction:
                                                     replace ">" with "/>"
                                                     delete "</item>"
fold gutter → foldService → EditorFacade.foldableAt → the children of the element
```

The workspace exposes `fixAll` as a document operation next to `format`, so the
toolbar button and the palette command are the same call, and the workbench
holds no correction logic of its own.

## Impact

- Spelling suggestions now carry the casing of the word they replace, so fixing
  `Teh` at the start of a sentence does not create a capitalisation complaint.
- `DocumentGateway` gained `fixAll`. The in-memory fake reports "nothing to do"
  rather than pretending to correct anything.
- The fold service reads the document text on every query. The facade caches
  trees by source, so the parse is paid once per document state.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 004, ADR 005 |
