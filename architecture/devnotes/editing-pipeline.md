# Editing pipeline

Everything the editor does starts from one of three questions asked of
`EditorFacade`, and all three begin with the same tolerant parse.

## Parse once, reuse everywhere

`EditorFacade.parse(source)` caches the last eight trees keyed by the source
string. Completion, linting, tag matching and the outline all call it, so a
keystroke parses once even though four features want a tree.

The parse never throws. `XmlScanner` emits tokens for half-typed tags, and
`XmlParser` recovers by unwinding the element stack and recording a diagnostic.
That is what lets the outline and the tag highlight keep working while the
document is momentarily invalid.

## Where each feature gets its answer

| Feature                 | Source of truth                                        |
| ----------------------- | ------------------------------------------------------ |
| Syntax colours          | `@codemirror/lang-xml` grammar + our `HighlightStyle`  |
| Auto-close tag          | `autoCloseTags` from `@codemirror/lang-xml`            |
| Auto-close quotes       | `closeBrackets` from `@codemirror/autocomplete`        |
| Auto-indent             | `indentOnInput` + `indentUnit` from preferences        |
| Closing-tag highlight   | our `TagMatcher` through the `matching-tag` plugin     |
| Completion              | our `CompletionService` over `IndexedSchemaProvider`   |
| Reference completion    | `ReferenceIndexPort`, bound by the link viewer         |
| Squiggly on bad English | `LanguageChecker` rules, surfaced by the linter        |
| Broken link warning     | `LinkDiagnosticProvider`, registered into the registry |
| Format                  | `XmlFormatter`, refuses a document with syntax errors  |

## Completion is document-based

There is no schema file. `IndexedSchemaProvider` learns element names, parent →
child pairs, attribute names and attribute values from every document that is
opened or saved, and ranks proposals by how often they were seen in that
position. A brand new workspace proposes nothing except the `reference`
snippet; after a few documents it proposes what the author actually writes.

## Language check is precision-first

The dictionary is a curated misspelling table, not a word list. A full word
list would flag every piece of domain jargon in a technical document, which
trains people to ignore the underline. The rules that fire without a dictionary
— repeated words, sentence capitalisation, `a`/`an` agreement, the lower-case
pronoun — are the ones that are almost always right.

Swapping in a real language service means binding another `DictionaryPort`, or
registering another `LanguageRule`; no other file changes.

## Formatting refuses broken input

`XmlFormatter` parses first and returns `err(...)` when a diagnostic of
severity `error` is present. Re-printing a tree recovered from broken markup
would silently move the user's text, which is worse than doing nothing.
