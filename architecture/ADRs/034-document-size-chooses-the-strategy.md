# ADR 034 [Accepted] - Document Size Chooses the Loading Strategy

Status: Accepted
Since: 2026-08-17

---

## Proposal

How a document is read is decided by the editor from its size and the storage's
abilities, not by a setting and not by a feature that can be turned on. Under
the threshold a document is read whole, as it always was. Over it — and only
where the storage can serve a range — the editor holds a window and moves it,
and a save states the bytes that changed rather than rewriting the file.

`StorageCapabilities` gains `ranges`, and `StorageDriver` gains the three
optional operations that make it true: `measure`, `readRange`, `replaceRange`.

## Purpose

A document of a gigabyte cannot be held. Not merely the string: the parse tree,
the syntax highlighting, the undo history and the diagnostics are each a
multiple of the text, and the first of them to be built decides whether the
window opens at all. The editor is in a better position to know this than the
person opening the file, who has asked for the document and not for a policy.

## Solves

- Opening a document larger than memory, rather than hanging on it.
- Saving a one-character change in a huge file for the cost of the change.
- Doing both without asking anyone to choose, and without a second editor.

## Considered & Rejected

- **A "large file mode" the user turns on.** Puts the question to the person
  least equipped to answer it, and the answer is always the same one the size
  already implies.
- **A separate viewer for big files.** Two editors to keep in step, and the
  moment one gains a feature the other is wrong. The user asked for XMLED to
  open the file, not for something else to.
- **Streaming the whole document through the editor.** Solves reading and not
  editing: an insertion near the start still rewrites everything after it.
- **Making the range operations required of every driver.** An API serving whole
  documents genuinely has no range to offer. Requiring it would mean either
  lying or excluding the browser host.

## Choice

A strategy, not an extension. `chooseStrategy(bytes, supportsRanges)` is a pure
function of two facts, and every part of the system that cares asks it rather
than carrying a flag. A storage without ranges yields `whole` whatever the size,
because being slow is better than refusing to open the file.

Windows are aligned to line boundaries. A byte offset lands wherever it lands,
and a window beginning mid-tag would hand the parser something that was never in
the document. A newline is one byte in UTF-8 and never appears inside a
multi-byte character, which makes it the one boundary safe to cut on.

## How

`LargeDocumentService` picks the strategy, reads windows around a position, and
turns an edited window into a `DocumentDelta` in the document's own coordinates
— common prefix and suffix removed, so a keystroke costs a keystroke. The editor
declares `RangedStorage`, four operations wide; `DriverRanges` in the
configuration layer adapts a storage driver to it, and is the only place that
knows both.

The desktop carries the three operations over three new IPC channels, so the
renderer gets them without learning what a path is. `NodeStorageDriver`
implements them against file handles, rewriting only the tail and only when the
edit changed the length.

The choice is made in `FileDocumentRepository`, because that is where bytes
become a buffer. Holding the text is already the repository's responsibility;
this makes _how much of it to hold_ a stated part of that responsibility rather
than an assumption buried in a `read` call. `EditorDocument.window` says which
happened, so a consumer that must care can ask and one that need not carries on
unchanged — `content` is the text the editor holds either way.

Saving follows from the same place: a windowed document is saved through
`deltaOf` and `replaceRange`, never by writing `content`, which would put the
window over the whole file and lose everything outside it.

## Impact

- Every `StorageCapabilities` literal now states `ranges`; the browser's
  document API states `false` and reads whole, which is correct for it.
- Offsets in this area are **bytes**, not characters. The two differ the moment
  a document contains anything outside ASCII, and mixing them silently corrupts.
- `readRange` drops a character the range cut in half rather than decoding it to
  a replacement character, so text returned is always text that was there.
- `DocumentRepository` gains `openAt`, which moves the window and returns the
  document unchanged when the position is already inside it — the common case,
  and the reason a caller may ask on every caret move and every scroll without
  thinking about it. It returns the position _restated for the new text_, since
  moving the window replaces the text an offset was measured against.
- Saving a windowed document re-reads its window afterwards: an edit moves
  everything after it, so the old window describes text that is no longer there.
- The window follows the **viewport** as well as the caret. Scrolling is how a
  reader moves furthest through a large document, and the caret does not move
  with them; the report is settled, because paging is a read and scrolling fires
  continuously.
- A window is never moved out from under unsaved edits — replacing the held text
  with another part of the file would discard them.

## A window is a fragment, not a document

Found against a real two-gigabyte file: the editor reported "missing closing tag
`</root>`" on a document whose last line is `</root>`, and "unexpected closing
tag `</root>`" once the reader reached the end. Neither was a defect in the
file. Both were the structural check asserting completeness about a _window_,
where the element the window opens inside is closed somewhere the editor is not
holding.

`DiagnosticInput` therefore carries `partial`, and the syntax provider drops
exactly the two findings that assert wholeness — `missing-close` and
`unexpected-close` — when it is set. Nothing else is suppressed: a malformed tag
is as wrong inside a fragment as anywhere, and trading a false report for a
missing true one would be no improvement.

## Reaching a position, not scrolling to it

The same file exposed the other half: at half a window per page, the end of two
gigabytes is thousands of pages away, and scrolling is the only way there. A
position outside the held text has no offset _into_ it, so it cannot be asked
for in the coordinates the editor speaks.

`openAtByte` addresses the document directly, and `revealFraction` turns "the
end" into a byte offset. `Ctrl+Shift+End` and `Ctrl+Shift+Home` are bound to it
and do nothing for a document held whole, where the editor's own navigation
already reaches both ends.

## The controls have to mean the document too

Binding a new key left the old ones lying. `Ctrl+End` still ran CodeMirror's
`cursorDocEnd`, which travelled to the end of the _window_ and stopped — on the
two-gigabyte file, about thirteen thousand lines in, with no sign that anything
remained. The command was not wrong; it was answering a smaller question than
the one being asked. `documentNavigation` binds `Mod-End` and `Mod-Home` above
the default keymap, and returns nothing at all when the editor is not windowed,
so the defaults stay in charge of every document held whole.

The scrollbar has the same problem and cannot be fixed the same way: it measures
what the editor holds, and it is not wrong either. So the editor does not try to
make it lie. `DocumentPager` sits beneath the text and describes the document —
which window of how many, which bytes of how many — stepping by whole windows,
the unit a windowed document actually moves in. It is rendered only when a
window exists, so an ordinary document keeps an ordinary scrollbar and gains no
chrome.

Its arithmetic names the first and last pages rather than calculating them. A
document is almost never a whole number of windows long, so aiming the last page
at where it "should" begin leaves the remainder unreachable — the same defect,
reintroduced as rounding.

## The rest of the corpus

Indexing and search read through `ResourceSource`, which gained the same
optional `measure`/`readRange` pair as the storage and file boundaries. Neither
holds a document it cannot afford to:

- **Indexing** takes at most a bounded head of any one resource. What an index
  learns from a document is its vocabulary, and a document states its vocabulary
  early; one enormous file must not cost the scan the whole workspace.
- **Search** walks a large resource a chunk at a time, with an overlap so a match
  across a boundary is still found and a de-duplication so it is reported once.
  Offsets and line numbers are translated back to the document, because a
  position in a chunk means nothing to a reader.
- **Replacement is refused** on a resource too large to read whole, and the
  refusal is reported. A plan is the resource's entire new text and the caller
  writes it as such, so planning one from a partial read would truncate the file
  — the worst possible outcome of a search-and-replace.

**Not yet done:** the graph still reads documents whole to extract references,
so a windowed document contributes only what the bounded read saw. It degrades
rather than failing, and the strategy is what tells it which documents those
are.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-17 | claude | 2        | ADR 017, ADR 024 |
