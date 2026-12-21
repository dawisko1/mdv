# Indexing the workspace

Completion proposes what the whole workspace contains, not what the open
document contains. This note is the practical side of ADR 021.

## The shape of it

`@mdv/indexer` is a domain that has never heard of Markdown. It knows three things:

- a **resource** — something with an id, a locator and a label;
- a **contributor** — anything that can turn a resource's content into entries;
- an **entry** — `{ kind, term, context?, weight? }`, counted per kind and scope.

The editing domain supplies the Markdown knowledge (`MarkdownVocabularyExtractor`:
code-block languages and `#tags`), the
configuration layer adapts one to the other, and neither domain imports the
other.

## Adding something to the index

Say you want headings indexed for a "go to heading" palette.

1. Write the extractor in the domain that understands the content. If headings
   are markup, that is the editing domain; expose it through its facade.
2. Adapt it in `src/config/src/adapters/`: an `IndexContributor` whose `extract`
   calls that facade and returns entries under a namespaced kind — `markdown.heading`.
3. Register it in `WorkspaceIndexServiceProvider.boot`. Providers are the only
   things allowed to register.
4. Query it wherever you need it: `indexer.suggest({ kind: 'markdown.heading' })`.

You do not touch the indexing domain to do any of this. If you find yourself
editing it, the thing you are adding is probably not a contributor.

## Two vocabularies, on purpose

| Source                  | Fed by                     | Knows about              |
| ----------------------- | -------------------------- | ------------------------ |
| Workspace index         | `scan()` and every save    | every document on disk   |
| `IndexedSchemaProvider` | `EditorFacade.open`/`save` | this session's documents |

`WorkspaceSchemaProvider` reads both, corpus first. The session half exists
because a document being written has tags the index has not been told about
yet.

## Cost

The scan is one read and one parse per document, run once after boot from
`indexWorkspaceGraph`. It is deliberately outside `boot` so a host can show its
window first. Everything after that is incremental: a save re-indexes exactly
one resource, and the store swaps that resource's counts rather than recounting
anything else.

`INDEX_EXTENSIONS` widens the corpus beyond `.md` and `.markdown` without
touching code.

## When it is not installed

Nothing breaks. `EditorTokens.VocabularyIndex` falls back to
`NullVocabularyIndex`, the corpus half is empty, and completion works from the
session vocabulary — exactly as it did before the index existed. Storybook and
most tests run this way.
