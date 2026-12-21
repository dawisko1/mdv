import { EditorSelection, type Extension } from '@codemirror/state'
import { keymap, type EditorView } from '@codemirror/view'

/**
 * Wraps every selection in a pair of markers, or unwraps it when it is wrapped.
 *
 * An empty selection gets the markers with the caret between them, ready to
 * type into.
 *
 * @param before - Marker written before the selection.
 * @param after - Marker written after it.
 * @returns A CodeMirror command.
 */
export function wrapSelection(
  before: string,
  after: string = before,
): (view: EditorView) => boolean {
  return (view: EditorView): boolean => {
    const { state } = view
    view.dispatch(
      state.changeByRange((selection) => {
        const outer = { from: selection.from - before.length, to: selection.to + after.length }
        const wrapped =
          outer.from >= 0 &&
          state.sliceDoc(outer.from, selection.from) === before &&
          state.sliceDoc(selection.to, outer.to) === after &&
          // `bold` inside `**bold**` is not italic: the `*` before it belongs to `**`.
          !partOfLongerRun(state.sliceDoc(outer.from - 1, outer.from), before) &&
          !partOfLongerRun(state.sliceDoc(outer.to, outer.to + 1), after)
        if (wrapped) {
          return {
            changes: [
              { from: outer.from, to: selection.from },
              { from: selection.to, to: outer.to },
            ],
            range: EditorSelection.range(outer.from, selection.to - before.length),
          }
        }
        return {
          changes: [
            { from: selection.from, insert: before },
            { from: selection.to, insert: after },
          ],
          range: EditorSelection.range(
            selection.from + before.length,
            selection.to + before.length,
          ),
        }
      }),
      { userEvent: 'input', scrollIntoView: true },
    )
    return true
  }
}

/**
 * Tests whether a marker is really the edge of a longer run of the same character.
 *
 * @param neighbour - The character just outside the marker.
 * @param marker - The marker, such as `*`.
 * @returns True when the neighbour extends the marker into a different one.
 */
function partOfLongerRun(neighbour: string, marker: string): boolean {
  return marker.length === 1 && neighbour === marker
}

/**
 * Turns the selection into the label of a link, leaving the caret where the
 * destination goes.
 *
 * @param view - Editor to act on.
 * @returns Always true: the key is handled.
 */
export function insertLink(view: EditorView): boolean {
  const { state } = view
  view.dispatch(
    state.changeByRange((selection) => {
      const label = state.sliceDoc(selection.from, selection.to)
      const insert = `[${label}]()`
      return {
        changes: { from: selection.from, to: selection.to, insert },
        range: EditorSelection.cursor(selection.from + insert.length - 1),
      }
    }),
    { userEvent: 'input', scrollIntoView: true },
  )
  return true
}

/**
 * The formatting keys every Markdown editor has.
 *
 * Bound in the editor rather than as workbench commands: they act on the
 * selection, which only the editor has, and a key the editor handled is not
 * passed on to the workbench's own shortcuts.
 *
 * @returns The keymap extension.
 */
export function markdownCommands(): Extension {
  return keymap.of([
    { key: 'Mod-b', run: wrapSelection('**') },
    { key: 'Mod-i', run: wrapSelection('*') },
    { key: 'Mod-Shift-x', run: wrapSelection('~~') },
    { key: 'Mod-k', run: insertLink },
  ])
}
