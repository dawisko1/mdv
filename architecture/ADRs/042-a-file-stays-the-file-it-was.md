# ADR 042 [Accepted] - A File Stays the File It Was

Status: Accepted
Since: 2026-12-25

---

## Proposal

The storage driver owns how a file is encoded, the editor owns how its line
breaks are spelled, and the parser reads look-alike characters as what they look
like. Nobody above them has to know, and an untouched part of a file is saved
byte for byte as it was.

## Purpose

Markdown files come from everywhere: a PowerShell redirect writes UTF-16, an old
Windows program its own code page, a script adds one `\n` to a file of `\r\n`,
and a browser puts a non-breaking space after a `#`. Each of these made headings
and bold disappear, and some were damaged on save.

## Solves

- A file mixing line breaks opened as one or two enormous lines, because
  CodeMirror's `lineSeparator` makes one spelling the only line break.
- UTF-16 and code-page files opened as garbage, and saving stored the garbage.
- Formatting turned a Windows file into a Unix one.

## Considered & Rejected

- **Normalising to UTF-8 and `\n` on open** - rejected: the document would be
  modified before anyone touched it, and every line would show up in a diff.
- **Asking the user for the encoding** - rejected for now: a mark, UTF-8 validity
  and the system language settle nearly every case.

## Choice

- `text-encoding.ts` in the disk driver detects the encoding on read, drops the
  byte order mark, and on write uses the encoding the file has. If an old page
  has no byte for a character, the file becomes UTF-8 instead of losing it.
- `line-endings.ts` lets CodeMirror split on every line break, remembers the most
  used spelling, and tracks the exceptions through edits.
- `readableSource` maps old Mac and Unicode line breaks, and odd spaces around a
  heading, quote, bullet or fence, to plain ones, one character for one, so
  offsets hold.

## How

`driver (bytes <-> text) -> workspace (text as stored) -> editor (lines) and
parser (readable text)`

## Impact

- Offsets outside the editor still count the stored text; `editorOffsetOf` and
  `textOffsetOf` are the only crossing, and diagnostics now use them too.
- Documents too large to hold are read by byte ranges and are still taken to be
  UTF-8.
- An old single-byte file from another part of the world is read in the page of
  this system's language, which can be the wrong one.

## Metadata

| Date       | Author | Revision | Related |
| ---------- | ------ | -------- | ------- |
| 2026-12-25 | mdv    | 1        | ADR 034 |
