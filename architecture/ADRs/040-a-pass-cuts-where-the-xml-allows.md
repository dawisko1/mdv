# ADR 040 [Accepted] - A Pass Cuts Where the XML Allows

Status: Accepted
Since: 2026-08-18

---

## Proposal

A pass over a large document never cuts a piece at the offset a read happened to
end on. It cuts in exactly one place: just after a complete construct — a tag, a
comment, a CDATA section, a processing instruction. Character data is never cut,
so every text node lands intact in one piece or the other.

`safeCutOf` and `firstSafeCutOf` in the editor model are the only places that
decide this, and every sweep uses them.

## Purpose

The problems list for a two-gigabyte file was a wall of findings that read:

```
Unterminated tag <met       <met
Unterminated tag <meta      <meta enabled="true" category="mumbo
Unterminated tag <item      <item i
Unterminated tag <va        <va
```

Not one of those is a document with a problem in it. Each is half a tag, handed
to a parser that correctly reported what it was given. The parser was right, the
sweep was wrong, and the output was a list of real-looking errors at exactly the
positions where nothing was wrong.

ADR 039 said the two modes share an interface and share nothing else. This is
the same lesson one level down: **a byte range is not a unit of XML.** Reading
in byte ranges is unavoidable — that is what storage offers — but handing one to
anything that parses is a category error, and the error is invisible because a
parser will always find something to say about a fragment.

## The second half of the same mistake

The first version of this cut on whitespace inside character data too, reasoning
that splitting text divides prose and nothing else. The structural findings
stopped, and the list filled with a different kind of noise:

```
A sentence starts with a capital letter    amet, consectetur adipiscing elit.</value>
A sentence starts with a capital letter    elit.</value>
```

Every one of those is a real sentence, correctly capitalised, reported as
lower-case because the piece began halfway through it. **Structural validity is
not the whole of correctness.** The parser was satisfied and the language rules
were not, because a piece is not merely something that parses — it has to be
something the document actually says.

So character data is not cut at all. A text node begins immediately after a `>`,
which is exactly where the remaining cut points are, so cutting there keeps every
text node whole for free.

## Solves

- The problems list stops inventing errors at every chunk boundary.
- Prose rules see whole sentences, so they stop reporting correct ones.
- A real unterminated tag stays visible, which suppressing the finding would
  have destroyed.
- The correction sweep stops parsing fragments it might then rewrite — the same
  bug in the one place that also writes.

## Considered & Rejected

**Add `unterminated-tag` to the completeness codes.** One line, and the noise
goes away. Rejected outright: a genuinely unterminated tag in the middle of a
real document would then be silent, and hiding a real error to hide a fake one
is the worst trade available. The test for this fix asserts both halves — no
false positives, and the real one still reported.

**Cut on line breaks.** Already in use by the correction and metrics sweeps, and
better than nothing. Rejected as insufficient: a tag may span lines, and the
reported document had plenty that did. It fixed the common case and left the
same failure waiting.

**Overlap the pieces and de-duplicate.** What the diagnostic sweep did, borrowed
from search. Rejected: overlap solves "a match is in neither piece", not "a piece
is not valid XML". Both pieces still parse as fragments, so both still report,
and de-duplication cannot tell a doubled real finding from a doubled fake one.

**Parse incrementally across the whole file and keep the parser state.** The
principled answer, and a much larger one. Rejected for now: it requires a
resumable parser this domain does not have. Cutting properly gets the same
result for every finding that is local to a piece, which is all of them except
element nesting, and nesting is already handled by `partial`.

## Choice

Cut where the markup allows, and let the pieces tile the file exactly.

One safe place, and the trade it makes is deliberate: a document that is one
enormous text node has no cut point at all, so a sweep carries it until the
carry limit gives up and takes it whole. That reintroduces the old symptom for a
document nobody writes, and the alternative reintroduced it for every document
with prose in it.

Cutting exactly also removed code. The diagnostic sweep no longer overlaps its
pieces and no longer de-duplicates findings across a boundary, because a finding
is now in one piece or the other and never both.

## How

`safeCuts` walks the text once, yielding every offset a cut may fall on;
`safeCutOf` takes the last and `firstSafeCutOf` the first. One scan, because the
rules do not depend on which end the caller cares about and stating them twice
is how two copies drift apart.

The scan is stateful in the ways that catch a naive one out:

- A `>` inside a quoted attribute value does not end a tag. `<item title="a > b" />`
  closes at the last bracket.
- A `<` inside a comment does not open one.
- CDATA ends at `]]>` and at nothing else.

Every sweep now carries the unfinished tail of each read into the next:

| Sweep       | Cuts with        | Direction | Why                                   |
| ----------- | ---------------- | --------- | ------------------------------------- |
| Diagnostics | `safeCutOf`      | forwards  | findings come out in document order   |
| Metrics     | `safeCutOf`      | forwards  | totals are sums over pieces that tile |
| Correction  | `firstSafeCutOf` | backwards | writing moves everything ahead of it  |

Search is the exception and stays on overlapping byte ranges: it matches text,
never parses, so a piece boundary costs it nothing but a missed match — which is
precisely what overlap is for.

## Impact

- **Anything added to a pass must say how it cuts.** The three above each state
  it and why. A fourth that does not will be wrong in this way.
- **A construct or text node longer than a read has no safe cut.** Each sweep
  carries up to four megabytes before giving up and taking the piece whole. A
  single tag that large is inconceivable; a text node that large is merely
  unusual, and would bring back the false prose findings for that document
  alone.
- **A finding carries a byte offset into the file**, because that is the only
  coordinate that outlives the sweep. Reaching one is an intent — the problems
  view asks the workspace to reveal the byte, the workspace asks the editing
  domain to move the window, and neither the view nor the sweep learns that
  either happened (ADR 027).
- **Following a reader and sending one are different operations.** Both move the
  window, and only the second moves the caret. `reveal` follows: it runs on every
  caret move and every scroll, and must never drag the caret along. `revealByte`
  and `revealFraction` send: a search result or a problem has to land the caret
  on it _even when the window already covered the position_, which is the case
  that looked like it worked and did nothing at all.
- **Lines no longer sum across pieces.** A piece that does not end on a line
  break shares its last line with the next, so the metrics sweep counts breaks
  and derives the line count once at the end.
- **Findings are placed by line, not offset.** Unchanged by this, and worth
  repeating: an offset into a piece names a position in something that stops
  existing when the sweep ends.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-18 | claude | 1        | ADR 034, ADR 039 |
