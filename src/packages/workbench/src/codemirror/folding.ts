import { codeFolding, foldGutter, foldService } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import type { EditorFacade } from '@mdv/editor/abstractions'

/**
 * Folding driven by the editor domain's own tree.
 *
 * CodeMirror's grammar could fold on its own, but it would disagree with the
 * outline and the diagnostics — both of which read the domain's tree. Asking
 * the domain keeps a half-typed document folding exactly where the rest of the
 * editor thinks its sections and code blocks are.
 *
 * @param editor - Facade providing the foldable regions.
 * @returns The folding extensions.
 */
export function markdownFolding(editor: EditorFacade): Extension {
  return [
    codeFolding(),
    foldGutter(),
    foldService.of((state, lineStart, lineEnd) => {
      const region = editor.foldableAt(state.doc.toString(), lineStart, lineEnd)
      return region ? { from: region.start, to: region.end } : null
    }),
  ]
}
