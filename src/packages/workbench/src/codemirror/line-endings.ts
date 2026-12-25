import {
  RangeSet,
  RangeSetBuilder,
  RangeValue,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Transaction,
  type TransactionSpec,
} from '@codemirror/state'
import { lineBreakOf, type LineBreak } from '@mdv/common'

/** A line break spelled differently from the rest of its document. */
class OddBreak extends RangeValue {
  // Held to the break itself: text typed on either side is not part of it, and
  // deleting the break deletes the exception.
  public override startSide = 1
  public override endSide = -1

  /**
   * Creates the exception.
   *
   * @param spelling - How the file writes this one break.
   */
  public constructor(public readonly spelling: LineBreak) {
    super()
  }

  /** {@inheritDoc RangeValue.eq} */
  public override eq(other: RangeValue): boolean {
    return other instanceof OddBreak && other.spelling === this.spelling
  }
}

/** How a document spells its line breaks. */
interface LineEndings {
  /** The break most lines use, and every new line gets. */
  readonly usual: LineBreak
  /** The breaks spelled otherwise, at their place in the editor's document. */
  readonly odd: RangeSet<OddBreak>
}

/** Replaces what is known about the line breaks, along with the text. */
const replaceEndings = StateEffect.define<LineEndings>()

const lineEndings = StateField.define<LineEndings>({
  create: () => ({ usual: '\n', odd: RangeSet.empty }),
  update: (value, transaction) => {
    for (const effect of transaction.effects) {
      if (effect.is(replaceEndings)) {
        return effect.value
      }
    }
    return transaction.docChanged && value.odd.size > 0
      ? { usual: value.usual, odd: oddAfter(value.odd, transaction) }
      : value
  },
})

/** The exceptions left after an edit: those still sitting on a line break. */
function oddAfter(odd: RangeSet<OddBreak>, transaction: Transaction): RangeSet<OddBreak> {
  let filterFrom = transaction.newDoc.length
  let filterTo = 0
  transaction.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
    filterFrom = Math.min(filterFrom, fromB)
    filterTo = Math.max(filterTo, toB)
  })
  return odd.map(transaction.changes).update({
    filter: (from, to) => transaction.newDoc.sliceString(from, to) === '\n',
    filterFrom,
    filterTo,
  })
}

/** Reads how a text spells its line breaks. */
function endingsOf(text: string): LineEndings {
  const usual = lineBreakOf(text)
  const odd = new RangeSetBuilder<OddBreak>()
  // A break is one character in the editor however many the file spends on it.
  let extra = 0
  for (const match of text.matchAll(/\r\n?|\n/gu)) {
    const spelling = match[0] as LineBreak
    if (spelling !== usual) {
      const at = match.index - extra
      odd.add(at, at + 1, new OddBreak(spelling))
    }
    extra += spelling.length - 1
  }
  return { usual, odd: odd.finish() }
}

/** The endings a state was opened with, or Unix ones when it was told nothing. */
function endingsIn(state: EditorState): LineEndings {
  return state.field(lineEndings, false) ?? { usual: '\n', odd: RangeSet.empty }
}

/**
 * Keeps a document's own line endings while it is edited.
 *
 * CodeMirror splits a document on `\n`, `\r\n` and `\r` alike and joins it with
 * `\n`, so left alone it hands back a different file. Its `lineSeparator` setting
 * is not the answer: it makes that one spelling the *only* line break, and a file
 * with a single Windows break among Unix ones then opens as two enormous lines,
 * with no heading or list in it (ADR 042). So the splitting is left alone and
 * the spelling of each break is remembered beside the document instead.
 *
 * @param text - Document text as it was read from storage.
 * @returns The extension remembering the breaks.
 */
export function keepLineEndings(text: string): Extension {
  return lineEndings.init(() => endingsOf(text))
}

/**
 * Replaces the whole document, line endings included.
 *
 * @param state - Editor state to replace the text of.
 * @param text - The new text, as storage holds it.
 * @returns The transaction to dispatch.
 */
export function replaceText(state: EditorState, text: string): TransactionSpec {
  return {
    changes: { from: 0, to: state.doc.length, insert: text },
    effects: replaceEndings.of(endingsOf(text)),
  }
}

/**
 * Reads the document back exactly as it should be stored.
 *
 * @param state - Editor state to read.
 * @returns The document text, every untouched line break as the file had it.
 */
export function textOf(state: EditorState): string {
  const { usual, odd } = endingsIn(state)
  const parts: string[] = []
  let at = 0
  odd.between(0, state.doc.length, (from, to, value) => {
    parts.push(state.doc.sliceString(at, from, usual), value.spelling)
    at = to
  })
  parts.push(state.doc.sliceString(at, state.doc.length, usual))
  return parts.join('')
}

/**
 * Turns a position in the stored text into a position in the editor.
 *
 * CodeMirror counts a line break as one character however many the file spends
 * on it, so on a Windows document its offsets run behind the text's by one per
 * line. Everything outside the editor — the workspace's caret, the outline, a
 * search result, the window a large document is read in — counts the text as it
 * is stored, and handing one of those offsets straight to the editor addresses
 * the wrong place, or past the end of a long enough document.
 *
 * @param state - Editor state the offset is for.
 * @param at - Offset into the text as {@link textOf} returns it.
 * @returns The equivalent offset in the editor, inside the document.
 */
export function editorOffsetOf(state: EditorState, at: number): number {
  const wanted = Math.max(0, at)
  let low = 1
  let high = state.doc.lines
  // Searched rather than calculated: lines are not a fixed length, so the only
  // way to a line is to look for the last one starting at or before the offset.
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (textOffsetOf(state, state.doc.line(middle).from) <= wanted) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  const line = state.doc.line(low)
  // Clamped to the line: an offset landing inside a line break itself has no
  // position in the editor, and the start of the break is the nearer of the two.
  return Math.min(line.to, line.from + (wanted - textOffsetOf(state, line.from)))
}

/**
 * Turns a position in the editor into a position in the stored text.
 *
 * The inverse of {@link editorOffsetOf}, and needed wherever an offset leaves
 * the editor: a caret reported back to the workspace is compared against text
 * the workspace holds, not against the editor's document.
 *
 * @param state - Editor state the offset came from.
 * @param at - Offset in the editor.
 * @returns The equivalent offset into the text as {@link textOf} returns it.
 */
export function textOffsetOf(state: EditorState, at: number): number {
  const { usual, odd } = endingsIn(state)
  const inside = Math.min(Math.max(0, at), state.doc.length)
  const breaksBefore = usual.length === 1 ? 0 : state.doc.lineAt(inside).number - 1
  let offset = inside + breaksBefore * (usual.length - 1)
  odd.between(0, inside, (_from, to, value) => {
    if (to <= inside) {
      offset += value.spelling.length - usual.length
    }
  })
  return offset
}
