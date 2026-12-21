# ADR 041 [Accepted] - Markdown is the document language

Status: Accepted
Since: 2026-12-19
Supersedes: ADR 006 (the link form), for this fork

---

## Proposal

Fork XMLED into mdv and make Markdown the one language its documents are
written in. Keep the architecture whole — container, domains, facades, ports,
drivers, events, apps — and replace only what knew it was reading XML: the
parser, the formatter, the outline, folding, tag pairing, self-closing,
vocabulary, link extraction and the CodeMirror language.

## Purpose

The editing product (tabs, splits, graph, problems, search, large documents,
indexing, the online stack) is worth the same for a folder of Markdown notes
as for a folder of XML. The original mdv was a single-window viewer; the user
wanted that app, architecture and all, for Markdown.

## Solves

- Markdown notes get the whole workbench without a second code base.
- Links take the two forms Markdown writers already use, and both feed one
  graph: `[[notes/guide#Intro|label]]` and `[label](../guide.md#intro)`.
- A rendered preview sits beside the source as a tab mode, not a second app.

## Considered & Rejected

- **A language-pluggable editor domain carrying XML and Markdown** — rejected
  for now: every consumer of the tree would have needed a second shape, for a
  product that only edits one language. The seams it would need are the ones
  this fork changed, so it stays possible.
- **A Markdown library's syntax tree (micromark, mdast) in the domain** —
  rejected: those trees answer "what does this render as", and the editor
  asks "where is the heading, the fence, the link target, the prose" while the
  document is half typed. A line-oriented parser that never backtracks more
  than a line answers that directly and keeps the domain free of a large
  dependency.
- **Rendering the preview in the view with a library of the view's choice** —
  rejected: a link resolves to a document and a heading by the domain's rules,
  so the domain renders (with `marked`) and the view only sanitises.

## Choice

`MarkdownTree` replaces `XmlDocumentTree` as the editor's model: blocks,
headings with GitHub slugs, code blocks, links, inline tags and prose, the
last with syntax blanked out so offsets survive. Every service that read the
XML tree reads this one instead; their contracts keep their shape.

| XMLED                            | mdv                                                     |
| -------------------------------- | ------------------------------------------------------- |
| `XmlParser` + `XmlScanner`       | `MarkdownParser` + `scanInline`                         |
| `XmlFormatter`                   | `MarkdownFormatter` (refuses an unclosed code block)    |
| `TagMatcher`                     | `PairMatcher` (the fences of a code block)              |
| `SelfClosingService`             | `ListContinuationService` (Enter in lists and quotes)   |
| elements / attributes vocabulary | code languages and `#tags`                              |
| `<reference to="doc#anchor" />`  | `[[doc#heading]]`, `[text](doc.md#heading)`             |
| anchors are `id` attributes      | anchors are heading slugs                               |
| cut after a complete construct   | cut after a blank line outside code (ADR 040 holds)     |
| —                                | `MarkdownRenderer`, `TaskListService`, preview tab mode |

A document identifier is still the workspace-relative path without its
extension. A wiki link names it that way; an inline link names it relative to
the document it is written in, and resolves to the same identifier. Moving a
document rewrites the target of each link in the style it was written in
(ADR 037).

## How

The editor domain owns parsing, rendering and every edit rule; the link
viewer reads `MarkdownTree.links` through its `ReferenceReader`; the
workbench swaps `@codemirror/lang-xml` for `@codemirror/lang-markdown` and
adds `PreviewView`, which sanitises with DOMPurify and highlights code with
highlight.js. Formatting keys (bold, italic, link) are view gestures and live
in the workbench; a key the editor handles is no longer also run as a
workbench command.

## Impact

- `TabMode` gains `preview`. `DocumentMetrics` counts headings, links and code
  blocks instead of elements and attributes.
- Relative images are not yet resolved in the preview: the storage ports serve
  text, and an image needs bytes.
- A wiki link resolves by workspace path, not by note name alone; resolving a
  bare name to the nearest file would need the index at parse time.
- The original single-window mdv viewer is kept under `legacy/`.

## Metadata

| Date       | Author | Revision | Related                    |
| ---------- | ------ | -------- | -------------------------- |
| 2026-12-19 | mdv    | 1        | ADR 006, ADR 034, 037, 040 |
