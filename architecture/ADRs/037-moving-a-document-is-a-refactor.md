# ADR 037 [Accepted] - Moving a Document Is a Refactor

Status: Accepted
Since: 2026-08-18

---

## Proposal

Renaming or moving a document and repointing the references into it are one
change, not two. `ReferenceRefactorService` rewrites the referring documents,
and the link-viewer's `NodeMoved` subscriber runs it _before_ asking the graph to
look again.

## Purpose

A reference is written `<reference to="guide#intro" />`, and `guide` is the
document's identifier — which is derived from its path. So a rename silently
invalidates every link into the document. Nothing throws, nothing is lost, and
the next time anyone opens the graph there is a hole where the document used to
be, with no trace of what put it there.

This is the same failure shape as ADR 036: the wrong answer is indistinguishable
from the right one. A renamed file looks exactly like a file that was always
called that, and a broken reference looks exactly like a reference someone typed
wrong.

## Solves

- Links survive a rename or a move, which is the only behaviour anyone expects.
- The graph stops reporting damage that the product itself caused.
- The user is told what was rewritten, because the refactor edited files they did
  not have open — a silent write to three other documents is indistinguishable
  from a bug the next time they read their diff.

## Considered & Rejected

**Make the identifier independent of the path.** A stable `id` attribute on the
root element, or a sidecar of generated identifiers, and a move stops mattering.
Rejected: it makes every document carry bookkeeping that exists only to serve
the graph, and a reference stops being readable — `to="guide"` says where to
look and `to="d41d8cd9"` does not. The path _is_ the good identifier; it just has
to be maintained.

**Let the graph repair itself.** Notice that a document with a given set of
anchors disappeared and an identical one appeared, and re-point on that basis.
Rejected: it guesses. Two documents renamed in the same breath, or a rename plus
an edit, and it repoints to the wrong one — quietly, in files the user did not
open.

**Refuse the move.** Warn that references point at the document and make the user
fix them first. Rejected: it turns the product into an obstacle, and the work it
refuses to do is work it could do exactly.

## Choice

Rewrite the referrers, in the domain that owns references, driven by the event
the storage domain already publishes. The link viewer is the only part of the
product that knows what a reference is, and the storage domain stays unaware
that anything follows from a rename.

## How

`ReferenceRefactorService` takes the file-system port, the workspace root and
the link index. Given the two paths it derives the old and new identifiers, asks
the index which documents reference the old one, and rewrites those.

Three things make it safe:

- **It matches the attribute, not the text.** An identifier is a perfectly
  ordinary word, and rewriting every occurrence of `guide` would edit prose that
  merely mentions the document. Only `to="…"` and `to='…'` are touched, and the
  quote style is preserved.
- **It keeps the anchor.** `to="guide#intro"` becomes `to="manual#intro"`: the
  anchor is a position _inside_ the document and moved with it.
- **It changes nothing else.** Reformatting a file as a side effect of renaming
  another one is not a refactor anybody asked for.

It returns the paths it rewrote, and the provider re-indexes exactly those before
the graph is read again. Leaving that out was the first version's bug: the files
on disk were correct and the index still held what they used to say, so the graph
reported the links as broken — the graph reporting that the refactor had failed.

Ordering matters and is deliberate. The subscriber repoints, then refreshes;
re-indexing first would record the hole and then fill it, which is visible.

## Impact

- **Any operation that changes a path has to go through this.** A future "move
  folder", or a bulk reorganise, is not finished when the files have moved.
- **The rewrite is textual.** It does not need the documents to parse, which is
  what lets it run over a workspace that is mid-edit — but it also means a
  `to` attribute on an element that is not `<reference>` would be rewritten. No
  such element exists today; if one appears, this has to learn the difference.
- **A document too large to hold is read whole here.** The referring documents
  are ordinary size in every workspace seen so far, and a gigabyte document full
  of references would need the chunked sweep of ADR 036 instead.
- **Undo does not cover it.** Writing a file is not undone by an editor's undo
  stack (ADR 022), which is why the user is told rather than left to notice.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-18 | claude | 1        | ADR 022, ADR 027 |
