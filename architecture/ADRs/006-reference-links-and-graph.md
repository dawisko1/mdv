# ADR 006 [Accepted] - References as `<reference to="doc#anchor" />`

Status: Accepted — superseded in mdv by ADR 041 (Markdown links)
Since: 2026-08-14

---

## Proposal

Model links between documents as a first-class element,
`<reference to="doc#anchor" />`, and derive the graph, the backlinks, the
completion targets and the broken-link warnings from that single form.

## Purpose

The product is an XML notebook: documents gain value from how they connect.
A link needs one written form that is valid XML, greppable, and unambiguous
enough to index.

## Solves

- One syntax for the whole feature set: graph, backlinks, completion, warnings.
- Targets stay readable: `guide#intro` names a document and an anchor.
- Anchors need no new attribute — any element carrying `id` is a target.
- A reference is inert markup: a document with links is still plain XML.

## Considered & Rejected

- **Wiki-style `[[doc#anchor]]` inside text** — rejected: it would need a second
  parser inside character data, and it is invisible to XML tooling.
- **`xlink:href` / XInclude** — rejected: heavier semantics than intended, and
  both imply transclusion rather than navigation.
- **An attribute on any element (`ref="…"`)** — rejected: the graph would depend
  on scanning every attribute of every element, and the intent of a link would
  be indistinguishable from a data attribute.

## Choice

A dedicated, usually self-closing element. `to` is required; the part before
`#` names the document (its workspace-relative path without the extension), the
optional part after `#` names an `id` inside it.

## How

- `ReferenceExtractor` reads references and anchors from a parsed tree.
- `LinkFacade` keeps the index, answers graph, backlink and anchor queries and
  publishes a change stream the graph view subscribes to.
- `LinkReferenceIndex` implements the editor's `ReferenceIndexPort`, so typing
  inside `to="…"` completes documents and anchors.
- `LinkDiagnosticProvider` registers with the editor and warns on targets that
  do not resolve.
- `ForceLayout` places the nodes deterministically, so the picture is stable
  between sessions.

## Impact

- Renaming a file breaks incoming references; a rename command that rewrites
  them is future work, and the broken-link warning is what makes it visible.
- The index is held in memory and rebuilt at start-up. A workspace of tens of
  thousands of documents would need it persisted.
- Anchors are `id` values, so duplicate ids inside one document make a target
  ambiguous; the first match wins.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 003, ADR 005 |
