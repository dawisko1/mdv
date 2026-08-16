import type { ChangeSpec, Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { EditorFacade } from '@xmled/editor/abstractions'

/**
 * Turns `<item>|</item>` into `<item/>` when the author types a slash.
 *
 * The view contributes the gesture and the transaction; whether the slash
 * means "close this element" — and what has to disappear for that to be true —
 * is decided by the domain, which is the only place that knows what the
 * element contains.
 *
 * @param editor - Facade deciding what the slash stands for.
 * @returns The input handling extension.
 */
export function selfClosingTags(editor: EditorFacade): Extension {
  return EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== '/' || from !== to) {
      return false
    }
    const edit = editor.selfClose(view.state.doc.toString(), from)
    if (!edit) {
      return false
    }
    view.dispatch({
      changes: changesOf(edit.removals, edit.insert, from),
      selection: { anchor: edit.caret },
      userEvent: 'input.type',
      scrollIntoView: true,
    })
    return true
  })
}

/**
 * Expresses the rewrite as one transaction.
 *
 * The first range is replaced by the inserted text and the rest are deleted,
 * so the whole thing costs a single undo step rather than three.
 */
function changesOf(
  removals: readonly { readonly start: number; readonly end: number }[],
  insert: string,
  caret: number,
): ChangeSpec {
  const [first, ...rest] = removals
  if (!first) {
    return { from: caret, insert }
  }
  return [
    { from: first.start, to: first.end, insert },
    ...rest.map((removal) => ({ from: removal.start, to: removal.end })),
  ]
}
