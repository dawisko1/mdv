import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { EditorFacade, CompletionItem } from '@xmled/editor/abstractions'

const VALID_FOR = /^[-A-Za-z0-9_:.#]*$/

/**
 * Adapts the domain completion service to CodeMirror.
 *
 * The view contributes nothing but the plumbing: what to propose, and where to
 * put the caret afterward, is decided by the editor domain.
 *
 * @param editor - Facade answering the requests.
 * @param documentId - Document being edited.
 * @returns A CodeMirror completion source.
 */
export function xmlCompletionSource(
  editor: EditorFacade,
  documentId: string,
): (context: CompletionContext) => CompletionResult | null {
  return (context: CompletionContext): CompletionResult | null => {
    const items = editor.complete({
      documentId,
      source: context.state.doc.toString(),
      offset: context.pos,
      explicit: context.explicit,
    })
    const first = items[0]
    if (!first) {
      return null
    }
    return {
      from: first.replaceRange.start,
      to: context.pos,
      options: items.map(toCompletion),
      validFor: VALID_FOR,
    }
  }
}

/** Maps one domain proposal onto a CodeMirror completion. */
function toCompletion(item: CompletionItem): Completion {
  return {
    label: item.label,
    detail: item.detail ?? '',
    type: item.kind,
    boost: item.score - 100,
    apply: (view, _completion, from, to) => {
      const caret = from + (item.cursorOffset ?? item.insertText.length)
      view.dispatch({
        changes: { from, to, insert: item.insertText },
        selection: { anchor: caret },
      })
    },
  }
}
