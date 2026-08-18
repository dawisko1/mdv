# ADR 039 [Accepted] - Huge Mode Is a Different Data Model

Status: Accepted
Since: 2026-08-18

---

## Proposal

A document held a window at a time is not a document with a smaller buffer. It
is a **different data model**, and in that model CodeMirror is not the document
— it is a viewport onto a file it has never seen.

So: **in windowed mode, nothing about the document may be derived from the
editor's state.** Not counts, not positions, not findings, not search results,
not line numbers. The editor renders what it is given and edits it locally. Every
question about the document is answered by reading the file.

## Purpose

ADR 034 chose the loading strategy by size. ADR 036 extended it to the scope of
operations. Both were right and both were applied one feature at a time, which
meant every new feature started out wrong and got fixed after someone noticed.

The metrics counter and the problems list were the fourth and fifth instances.
The status bar read `22 w` for a two-gigabyte file. The problems list reported
the findings of half a megabyte as the findings of the workspace — and a clean
problems list is exactly what someone opens one to see.

Fixing them individually would have been the fourth and fifth time. The pattern
is not "some features forgot about windowing"; it is that **the two modes share
an interface and share nothing else**, and any code written against that
interface without knowing which mode it is in will be correct for one and quietly
wrong for the other.

The failure is always the same shape, and it is the shape that makes it
dangerous: _the wrong answer is indistinguishable from the right one_. A word
count that is too small is a word count. A problems list that is too short is a
problems list. There is nothing to notice.

## Solves

- Names the rule, so the next feature starts correct instead of being corrected.
- Gives the rule a test: does this read `buffer.content`, `state.doc`, or a
  CodeMirror offset, and would it still be right at two gigabytes?
- Makes the honest answer available — "not yet" — instead of forcing a choice
  between waiting and lying.

## Considered & Rejected

**Make the buffer always hold the whole document.** The problem disappears
because the model does. Rejected by ADR 034: a two-gigabyte string, its parse
tree, its highlighting and its undo history do not fit, and pretending otherwise
is where this started.

**Give CodeMirror the whole document through a lazy document source.** CodeMirror
6 can be fed a `Text` built from chunks. Rejected: it makes the editor's offsets
document offsets, which sounds like the fix and is not — the parse tree,
highlighting, undo history and every extension still materialise over what is
addressed, so the cost comes back with the interface intact and the ceiling
hidden.

**Detect the mode inside each feature.** What was happening already, one `if`
at a time. Rejected: it puts the decision at the call site, which is exactly
where it keeps being forgotten. The strategy has to choose, not the caller.

**Refuse the features on large documents.** Grey out the word count, hide the
problems list. Rejected: they are answerable, just not from the buffer. Refusing
to answer a question you can answer is a worse product than answering it slowly.

## Choice

Two models, one facade, and the facade chooses.

A caller asks `metricsOf(path, content, window)` and does not branch. With no
window it gets an answer from the text in hand, immediately. With a window it
gets `null` — meaning **not yet, not nothing** — and a pass starts; the answer
arrives through an observable.

`null` carries its weight here. It is the only value that lets a view show the
difference between "measured" and "measuring", which is the difference the old
code could not express and therefore got wrong.

## How

| Question            | Held whole          | Held in a window                             |
| ------------------- | ------------------- | -------------------------------------------- |
| What line is this?  | CodeMirror          | `LineIndexService`, counted and marked       |
| How much is there?  | `measureDocument`   | `DocumentMetricsService`, summed over a pass |
| What is wrong?      | `DiagnosticService` | `DocumentDiagnosticService`, swept in pieces |
| Where is this text? | CodeMirror search   | `DocumentSearchService`, walked with overlap |
| Fix everything      | in the buffer       | `DocumentCorrectionService`, swept backwards |
| Where am I?         | scrollbar           | `DocumentPager`, in bytes and windows        |

Every right-hand entry goes through `DocumentPassService`, and each pass has to
answer the same two questions: **how are the pieces cut, and what stops a thing
at a boundary being counted twice or not at all?**

- **Search and diagnostics** overlap their pieces and keep only findings that
  begin in the new part. A match across a boundary is in neither piece otherwise.
- **Metrics** cut at line breaks and carry the tail, so pieces tile the file
  exactly. Overlapping and slicing it off cut words in half — three boundaries,
  three extra words, in a total nobody can check by hand.
- **Correction** cuts at line breaks and goes backwards, because writing changes
  the length of everything ahead of it.

The differences are not arbitrary and are not interchangeable. Each pass states
which it uses and why.

## Impact

- **The rule to apply when reviewing.** Anything reading `buffer.content`,
  `state.doc` or a CodeMirror offset and calling the result a fact about the
  document is wrong for large files. It will typecheck and it will pass its
  tests on a small fixture.
- **Answers arrive late, so views need three states**, not two: known, not yet,
  and not applicable. A view with only "value" and "empty" will show the wrong
  one.
- **Byte offsets and editor offsets are different coordinates** and neither
  converts to the other cheaply. A finding from a sweep is placed by _line_,
  because an offset into a piece names a position in something that stops
  existing when the sweep ends.
- **Caches are per path and are thrown away when the file changes.** A count
  that survives an edit is worse than no count, for the same reason as
  everything else here: it looks exactly like a count.
- **Whole-document questions cost a read of the whole document.** They are
  background work with progress and a stop, never something done between two
  frames.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-18 | claude | 1        | ADR 034, ADR 036 |
