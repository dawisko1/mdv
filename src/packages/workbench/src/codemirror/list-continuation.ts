import { Prec, type ChangeSpec, type Extension } from '@codemirror/state'
import { keymap, type EditorView } from '@codemirror/view'
import type { EditorFacade } from '@mdv/editor/abstractions'

/**
 * Continues a list or a quote when the author presses Enter.
 *
 * The view contributes the key and the transaction; whether Enter means "next
 * item", "next quote line" or "end of the list" is decided by the domain,
 * which is the only place that knows what the line is.
 *
 * @param editor - Facade deciding what Enter stands for.
 * @returns The key handling extension.
 */
export function listContinuation(editor: EditorFacade): Extension {
  return Prec.high(
    keymap.of([
      {
        key: 'Enter',
        run: (view: EditorView): boolean => {
          const { main } = view.state.selection
          if (!main.empty || view.state.selection.ranges.length > 1) {
            return false
          }
          const edit = editor.continueList(view.state.doc.toString(), main.head)
          if (!edit) {
            return false
          }
          view.dispatch({
            changes: changesOf(edit.removals, edit.insert, main.head),
            selection: { anchor: edit.caret },
            userEvent: 'input',
            scrollIntoView: true,
          })
          return true
        },
      },
    ]),
  )
}

/**
 * Expresses the edit as one transaction, so it costs a single undo step.
 *
 * The first range is replaced by the inserted text and the rest are deleted.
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
