import { RangeSetBuilder, type Extension } from '@codemirror/state'
import { Decoration, ViewPlugin, type DecorationSet, type EditorView } from '@codemirror/view'
import type { EditorFacade } from '@mdv/editor/abstractions'

const mark = Decoration.mark({ class: 'cm-matching-pair' })

/**
 * Highlights both fences of the code block the caret sits on.
 *
 * The pairing is computed by the editor domain, which keeps the rule testable
 * without a DOM; brackets are left to CodeMirror's own bracket matching.
 *
 * @param editor - Facade pairing the delimiters.
 * @returns The highlighting extension.
 */
export function matchingPairHighlighter(editor: EditorFacade): Extension {
  return ViewPlugin.fromClass(
    class {
      public decorations: DecorationSet

      public constructor(view: EditorView) {
        this.decorations = buildDecorations(editor, view)
      }

      public update(update: {
        docChanged: boolean
        selectionSet: boolean
        view: EditorView
      }): void {
        if (update.docChanged || update.selectionSet) {
          this.decorations = buildDecorations(editor, update.view)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  )
}

/** Builds the decoration set for the current caret position. */
function buildDecorations(editor: EditorFacade, view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  const match = editor.matchPair(view.state.doc.toString(), view.state.selection.main.head)
  if (match) {
    builder.add(match.open.start, match.open.end, mark)
    builder.add(match.close.start, match.close.end, mark)
  }
  return builder.finish()
}
