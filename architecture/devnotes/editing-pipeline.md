# Editing pipeline

Everything the editor does starts from one of three questions asked of
`EditorFacade`, and all three begin with the same tolerant parse.

## Parse once, reuse everywhere

`EditorFacade.parse(source)` caches the last eight trees keyed by the source
string. Completion, linting, tag matching and the outline all call it, so a
keystroke parses once even though four features want a tree.

The parse never throws. `MarkdownParser` reads blocks a line at a time and
`scanInline` reads links, code spans and tags; a construct that does not
complete (a fence never closed, a `[[` without `]]`) is recorded as a diagnostic
and the rest is read as text. That is what lets the outline, folding and the
preview keep working while the document is half typed.

## Where each feature gets its answer

| Feature                 | Source of truth                                         |
| ----------------------- | ------------------------------------------------------- |
| Syntax colours          | `@codemirror/lang-markdown` (+ code-block languages)    |
| Auto-close brackets     | `closeBrackets` from `@codemirror/autocomplete`         |
| Auto-indent             | `indentOnInput` + `indentUnit` from preferences         |
| Code-fence highlight    | our `PairMatcher` through the `matching-pair` plugin    |
| Lists continue on Enter | our `ListContinuationService`, `list-continuation.ts`   |
| Bold / italic / link    | `markdown-commands.ts` (view gestures, no domain rule)  |
| Preview                 | `MarkdownRenderer`, sanitised in `preview-view.tsx`     |
| Folding                 | our `FoldingService` through a CodeMirror `foldService` |
| Completion              | our `CompletionService` over `WorkspaceSchemaProvider`  |
| Reference completion    | `ReferenceIndexPort`, bound by the link viewer          |
| Squiggly on bad English | `LanguageChecker` rules, surfaced by the linter         |
| Broken link warning     | `LinkDiagnosticProvider`, registered into the registry  |
| Format                  | `MarkdownFormatter`, refuses an unclosed code block     |
| Fix all                 | our `QuickFixService`, over every diagnostic provider   |

## Completion is corpus-based

There is no schema file. Completion proposes what the workspace already
contains, ranked by how often each name was seen in that position, and it reads
from two places at once:

- the **workspace index** — every document below the root, scanned after boot
  and refreshed per document on save (ADR 021);
- the **session vocabulary** — `IndexedSchemaProvider`, fed as documents are
  opened and saved, which covers markup that has not reached the index yet.

`WorkspaceSchemaProvider` merges the two, corpus first, dropping duplicates. A
host that installs no index gets the session half alone, which is what the
editor did before indexing existed.

## Two edits the domain decides and CodeMirror applies

Folding and the self-closing slash both read the tolerant tree rather than
CodeMirror's grammar, so they agree with the outline and the tag highlight in a
document that is momentarily invalid (ADR 022).

Typing `/` inside an open tag rewrites `<item>|</item>` into `<item/>` in one
transaction — one undo step. It deliberately does nothing inside an attribute
value, in the middle of an attribute list, or when the element holds content
that collapsing it would delete.

## Fixing everything at once

The ✓ button and `Shift-Alt-P` apply every correction the diagnostics propose:
misspellings, repeated words, sentence casing, `a`/`an`. A diagnostic without a
suggested replacement is reported and left alone — which is why a reference
pointing at a missing document is never "fixed": only the author knows which
document was meant.

Fixes are applied back to front so earlier offsets stay valid, and overlapping
fixes are dropped rather than stacked.

## Language check is precision-first

The dictionary is a curated misspelling table, not a word list. A full word
list would flag every piece of domain jargon in a technical document, which
trains people to ignore the underline. The rules that fire without a dictionary
— repeated words, sentence capitalisation, `a`/`an` agreement, the lower-case
pronoun — are the ones that are almost always right.

Swapping in a real language service means binding another `DictionaryPort`, or
registering another `LanguageRule`; no other file changes.

## Formatting refuses broken input

`MarkdownFormatter` parses first and returns `err(...)` when a code block never
closes. Everything after an unclosed fence is code, and "tidying" it would
rewrite text the author never meant to be code, which is worse than doing
nothing.
