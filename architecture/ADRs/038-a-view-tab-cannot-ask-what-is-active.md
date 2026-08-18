# ADR 038 [Accepted] - A View Tab Cannot Ask What Is Active

Status: Accepted
Since: 2026-08-18

---

## Proposal

Anything reporting on "the current document" resolves it through
`useDocumentInFocus`, never through `workspace.activeTab()`. A view that is a
tab becomes the active tab the moment it opens, so the active tab is the one
thing it must not ask about.

## Purpose

ADR 030 made a view a tab, which was right and has paid for itself. This is the
consequence nobody wrote down.

The metrics view is a tab that reports on the active document. Opening it makes
_it_ the active tab, so it asked which document was active, got itself, and
reported that nothing was open. The status bar had the same bug from the other
direction: its readings open views, so following one of its own links blanked
it. Both were found by clicking, not by tests — the components are correct in
isolation and wrong the moment they are on screen together.

The general shape: **a component that is part of the layout cannot use the layout
to find its subject.** It is standing in the answer.

## Solves

- A view about the current document keeps working once it is open.
- The status bar stays on the document while the user visits Problems or
  Metrics, which is exactly when they want it.
- The next view tab that reports on a document inherits the fix rather than the
  bug.

## Considered & Rejected

**Pass the document in when the view is opened.** `openView(view, title,
documentId)`. Rejected: it freezes the answer. The tab stays open while the user
moves between documents, and it would keep reporting on whichever one was in
front when they clicked.

**Give a view tab a flag that excludes it from "active".** Rejected: it makes
`activeTab()` mean two different things depending on the caller, which is worse
than a caller choosing the right question.

**Track the previously active document in the workspace.** Rejected: it is state
that exists only to paper over this, and it has to be right across splits,
closes and session restore — three places to get it wrong for one derived value.

## Choice

Derive it, in the workbench, from state that already exists. The active tab when
it holds a document; otherwise the nearest tab that does, preferring the active
panel because that is where the reader was looking.

Deriving beats remembering: there is no extra state to keep true, and the answer
is correct after a split, a close, or a restore without any of them knowing.

## How

`useDocumentInFocus` walks the panel tree, active panel first, and returns the
first tab with a `documentId`. `WorkbenchStatus`, `DocumentMetricsView` and
anything else of the kind use it in place of `workspace.activeTab()`.

Two smaller conventions settled alongside it, neither big enough for an ADR of
its own but both worth stating once:

- **A count is a question.** "3 errors" states a number and answers nothing; the
  question behind it is always _which_. Status readings that lead somewhere are
  buttons, and the errors reading opens the problems view. Readings that lead
  nowhere stay plain text, so nothing looks clickable that is not. The detail
  arrives in three steps — what fits on the bar, the full set on hover, the whole
  thing as a tab — because a status bar is glanced at rather than read.
- **An estimate says it is one.** The token count is labelled approximate
  everywhere it appears, and the metrics view says so in words. Every model
  tokenises differently and none will say how without being asked, so a number
  presented as exact is one somebody budgets against.

## Impact

- **Every future view tab that reports on a document must use it.** The failure
  is silent and looks like an empty state, which is the most plausible thing a
  view can show.
- **"Nearest tab with a document" is a heuristic.** With two editor panels open
  and a view tab focused, it picks the active panel's document — usually right,
  and not provably right. A user who wants a specific document can focus it.
- **The problems and metrics views measure what is loaded.** For a document held
  a window at a time that is the window, not the file (ADR 034); both say so
  rather than reporting a number that looks whole.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-18 | claude | 1        | ADR 030, ADR 034 |
