import { RangeSetBuilder, type Extension } from '@codemirror/state'
import { Decoration, ViewPlugin, type DecorationSet, type EditorView } from '@codemirror/view'
import type { EditorFacade } from '@xmled/editor/abstractions'

const mark = Decoration.mark({ class: 'cm-matching-tag' })

/**
 * Highlights the closing tag that matches the tag under the caret.
 *
 * The pairing itself is computed by the editor domain, which keeps the rule —
 * innermost element whose opening or closing tag covers the caret — testable
 * without a DOM.
 *
 * @param editor - Facade pairing the tags.
 * @returns The highlighting extension.
 */
export function matchingTagHighlighter(editor: EditorFacade): Extension {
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
  const match = editor.matchTag(view.state.doc.toString(), view.state.selection.main.head)
  if (match) {
    const [first, second] =
      match.open.start <= match.close.start ? [match.open, match.close] : [match.close, match.open]
    builder.add(first.start, first.end, mark)
    builder.add(second.start, second.end, mark)
  }
  return builder.finish()
}
