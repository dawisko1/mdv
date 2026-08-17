import {
  EditorState,
  type ChangeSet,
  type Extension,
  type TransactionSpec,
} from '@codemirror/state'
import type { TextRange } from '@xmled/common'
import type { EditorFacade } from '@xmled/editor/abstractions'

/** A name is only mirrored while it still looks like one. */
const NAME = /^[-A-Za-z0-9_:.]+$/

/** The single change a transaction made, when it made exactly one. */
interface SoleChange {
  /** Start of the replaced range, in the document before the change. */
  readonly from: number
  /** End of the replaced range, in the document before the change. */
  readonly to: number
  /** Text put in its place. */
  readonly insert: string
}

/**
 * Renames the matching tag whenever one end of a pair is edited.
 *
 * Renaming an element meant editing it twice and remembering to, which is how
 * a document ends up with `<section>…</sectoin>`. The pairing itself is the
 * editor domain's rule — the innermost element whose tag covers the caret — so
 * the view contributes only the mirroring.
 *
 * @param editor - Facade pairing the tags.
 * @returns The transaction filter performing the mirrored edit.
 */
export function linkedTagRename(editor: EditorFacade): Extension {
  return EditorState.transactionFilter.of((transaction) => {
    if (!transaction.docChanged) {
      return transaction
    }
    const change = soleChangeOf(transaction.changes)
    if (!change) {
      return transaction
    }
    const before = transaction.startState.doc.toString()
    const mirrored = mirrorOf(editor, before, change)
    if (!mirrored) {
      return transaction
    }
    return [
      transaction,
      {
        changes: {
          from: transaction.changes.mapPos(mirrored.at.start),
          to: transaction.changes.mapPos(mirrored.at.end),
          insert: mirrored.name,
        },
        sequential: true,
      } satisfies TransactionSpec,
    ]
  })
}

/**
 * Reads the one change a transaction made.
 *
 * Mirroring is only attempted for a single edit: a multi-cursor rename or a
 * paste spanning tags has no one counterpart to follow, and guessing at one
 * would corrupt the document rather than help.
 *
 * @param changes - Change set of the transaction.
 * @returns The change, or `null` when there was not exactly one.
 */
function soleChangeOf(changes: ChangeSet): SoleChange | null {
  const found: SoleChange[] = []
  changes.iterChanges((from, to, _fromB, _toB, inserted) => {
    found.push({ from, to, insert: inserted.toString() })
  })
  return found.length === 1 ? (found[0] ?? null) : null
}

/**
 * Works out which tag should follow the edit, and what it should say.
 *
 * @param editor - Facade pairing the tags.
 * @param before - Document text before the change.
 * @param change - The change that was made.
 * @returns The range to rewrite and its new text, or `null` to do nothing.
 */
function mirrorOf(
  editor: EditorFacade,
  before: string,
  change: SoleChange,
): { readonly at: TextRange; readonly name: string } | null {
  const match = editor.matchTag(before, change.from)
  if (!match) {
    return null
  }
  const edited = [match.open, match.close].find((side) => covers(side, change))
  const counterpart = edited === match.open ? match.close : match.open
  if (!edited || edited === counterpart) {
    return null
  }
  const name =
    before.slice(edited.start, change.from) + change.insert + before.slice(change.to, edited.end)
  // A name mid-deletion is not a rename to mirror; leaving the pair alone keeps
  // the other tag readable until the new name is actually a name.
  return NAME.test(name) ? { at: counterpart, name } : null
}

/** Tests whether an edit falls entirely inside one tag's name. */
function covers(name: TextRange, change: SoleChange): boolean {
  return change.from >= name.start && change.to <= name.end
}
