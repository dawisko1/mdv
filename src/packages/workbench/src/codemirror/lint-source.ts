import type { Diagnostic as CodeMirrorDiagnostic } from '@codemirror/lint'
import type { EditorView } from '@codemirror/view'
import type { Diagnostic, EditorFacade } from '@xmled/editor/abstractions'

/**
 * Adapts the aggregated domain diagnostics to the CodeMirror linter, which
 * draws the squiggly underlines.
 *
 * @param editor - Facade producing the diagnostics.
 * @param documentId - Document being edited.
 * @param languageCheck - False to hide natural language findings.
 * @returns A CodeMirror lint source.
 */
export function xmlLintSource(
  editor: EditorFacade,
  documentId: string,
  languageCheck: boolean,
): (view: EditorView) => CodeMirrorDiagnostic[] {
  return (view: EditorView): CodeMirrorDiagnostic[] =>
    editor
      .diagnose(documentId, view.state.doc.toString())
      .filter((item) => languageCheck || item.source !== 'language')
      .map((item) => toCodeMirror(item, view))
}

/** Maps one domain diagnostic onto its CodeMirror shape, quick fixes included. */
function toCodeMirror(item: Diagnostic, view: EditorView): CodeMirrorDiagnostic {
  const length = view.state.doc.length
  return {
    from: Math.min(item.range.start, length),
    to: Math.min(Math.max(item.range.end, item.range.start + 1), length),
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
