import type { Diagnostic as CodeMirrorDiagnostic } from '@codemirror/lint'
import { StateEffect, type Transaction } from '@codemirror/state'
import type { EditorView, ViewUpdate } from '@codemirror/view'
import type { Diagnostic, EditorFacade } from '@mdv/editor/abstractions'
import { editorOffsetOf, textOf } from './line-endings'

/**
 * Asks the linter to look again although the document has not changed.
 *
 * A broken reference is a statement about the *workspace*: it stops being true
 * when another document gains the anchor, and this one is not edited at all.
 * The linter only re-runs on a document change, so without something to
 * dispatch there is no way to tell it the answer moved underneath it.
 */
export const relintNow = StateEffect.define<null>()

/**
 * Recognises the request to look again.
 *
 * Handed to `linter` as `needsRefresh`, which is the only hook it offers for a
 * reason to re-lint that is not a document change. `forceLinting` alone cannot
 * do it: it runs a lint that is already pending, and after the first pass
 * nothing is.
 *
 * @param update - Update the linter is considering.
 * @returns True when a re-lint was asked for.
 */
export function askedToRelint(update: ViewUpdate): boolean {
  return update.transactions.some((transaction: Transaction) =>
    transaction.effects.some((effect) => effect.is(relintNow)),
  )
}

/**
 * Adapts the aggregated domain diagnostics to the CodeMirror linter, which
 * draws the squiggly underlines.
 *
 * @param editor - Facade producing the diagnostics.
 * @param documentId - Document being edited.
 * @param languageCheck - False to hide natural language findings.
 * @param partial - True when the editor holds a window of a larger document.
 * @returns A CodeMirror lint source.
 */
export function markdownLintSource(
  editor: EditorFacade,
  documentId: string,
  languageCheck: boolean,
  partial = false,
): (view: EditorView) => CodeMirrorDiagnostic[] {
  return (view: EditorView): CodeMirrorDiagnostic[] =>
    editor
      .diagnose(documentId, textOf(view.state), { partial })
      .filter((item) => languageCheck || item.source !== 'language')
      .map((item) => toCodeMirror(item, view))
}

/** Maps one domain diagnostic onto its CodeMirror shape, quick fixes included. */
function toCodeMirror(item: Diagnostic, view: EditorView): CodeMirrorDiagnostic {
  // The findings count the stored text, where a Windows break is two characters.
  // Used as they are, each squiggle sat one character further off per line, and
  // the replacement it offers was written there.
  const from = editorOffsetOf(view.state, item.range.start)
  const to = editorOffsetOf(view.state, item.range.end)
  return {
    from,
    to: Math.min(Math.max(to, from + 1), view.state.doc.length),
    severity: item.severity === 'hint' ? 'info' : item.severity,
    source: item.source,
    message: item.message,
    actions: (item.suggestions ?? []).map((suggestion) => ({
      name: `Replace with “${suggestion}”`,
      apply: (target, from, to) => {
        target.dispatch({ changes: { from, to, insert: suggestion } })
      },
    })),
  }
}
