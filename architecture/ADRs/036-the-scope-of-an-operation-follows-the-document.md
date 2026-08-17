# ADR 036 [Accepted] - The Scope of an Operation Follows the Document

Status: Accepted
Since: 2026-08-17

---

## Proposal

ADR 034 made the size of a document choose how it is _loaded_. This extends the
same rule to what is _done_ to it: an operation over a document is scoped by the
document's size, not by how much of it the editor happens to be holding.

Work that cannot be done between two frames is run through `TaskCentre` — a
package shaped exactly like `NotificationCentre`, holding facts about running
work and no picture of them.

## Purpose

Three reports, one shape. The gutter numbered a window from `1` however far into
the file it sat. Search searched the window and answered "no matches" about a
document containing thousands. Fix-all corrected the window and reported
success.

None of these were broken code. Each was a component answering correctly about
the text in front of it, in a product where that text had stopped being the
document. The failure is that _the answer is indistinguishable from the truth_ —
a gutter that says `1`, a search that says nothing was found, a button that says
it fixed everything. A visible error would have been kinder.

So the rule generalises. Loading a window is one instance of it; counting lines,
searching and correcting are three more.

## What follows from it

**A pass is the one way to read a whole large file.** `DocumentPassService`
chains chunks by the byte offsets that were _asked for_, never by the length of
what came back — a ranged read may drop a character cut in half at either edge,
so lengths lie and requested offsets do not. It repeats a little of each chunk so
a match across a boundary is still found, reports against the file, and yields
between chunks so the window paints.

**Line numbers are counted, not guessed.** Line breaks are not evenly spaced, so
the only way to know how many precede a position is to have looked.
`LineIndexService` looks on demand, leaving a mark every megabyte: reading
forward costs the ground newly covered, coming back costs nothing, and any
position costs one short read from the nearest mark.

Crucially the count is **not awaited**. The reader asked to see the text, and a
pass over two gigabytes is not a wait they agreed to. The window arrives without
a number, the gutter shows a dash rather than a number that looks like an answer,
and `linesCounted` announces when the real one is available. The edge subscribes;
the editing domain never learns that a gutter exists.

**Search takes over the search key.** `Mod-F` opens a search that walks the file;
CodeMirror's `searchKeymap` is withheld when the document is windowed. Results
are positions in the _file_, so choosing one moves the window. A result set is
capped, and a capped set says so — "2000 matches" and "at least 2000 matches" are
different answers.

**Correction sweeps backwards, on line boundaries.** Every correction changes the
length of the file, so an offset ahead of one is worthless afterwards; working
from the end means every offset still to be used was measured before anything
moved. Pieces are cut at line breaks because a piece cut mid-line parses as
something the document does not say, and each is corrected as a _fragment_ so
nothing is reported unclosed merely for being closed elsewhere. Stopping halfway
leaves a consistent file: each piece is a whole correction of a real stretch.

## Who tells whom

The three lanes of ADR 027, unchanged:

| Who              | Lane       | What                                           |
| ---------------- | ---------- | ---------------------------------------------- |
| Editing domain   | dependency | asks `LongWork` for somewhere to report        |
| Composition root | —          | binds `TaskCentre` to `LongWork`; knows both   |
| Task centre      | event      | publishes what is running and what has ended   |
| Workbench        | event      | draws the status bar, raises the notifications |

The editing domain declares `LongWork` and `WorkProgress` in its own contracts —
what it _needs_, as it does for `RangedStorage` — and has no idea a status bar
exists. The centre holds running work and has no idea what a document is.
`CentreLongWork` in `src/config/src/adapters` is the only thing that knows both.

Whether an ending is worth interrupting someone for is decided at the edge,
because it is a question about the person rather than about the work. Failures
and stops raise a notification; work that merely finished does not — a toast for
every completed count is how a user learns to dismiss toasts unread.

## Not yet done

- **Create missing documents** still reads each document whole to find its
  references, so on a windowed document it sees only what a bounded read saw. It
  degrades rather than failing, and the strategy is what tells it which documents
  those are.
- **Replace across a whole file** is not offered. Search finds matches anywhere;
  rewriting them all is a sweep like the correction one and has not been written.
- **Yielding is cooperative**, not a worker. `Yielding` is a bound port precisely
  so a host with a better answer — an idle callback, a worker, a frame boundary —
  can give one without anything above it changing.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-17 | claude | 1        | ADR 027, ADR 034 |
