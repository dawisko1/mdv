import { codeFolding, foldGutter, foldService } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import type { EditorFacade } from '@xmled/editor/abstractions'

/**
 * Folding driven by the editor domain's own tree.
 *
 * CodeMirror's grammar could fold on its own, but it would disagree with the
 * outline, the tag highlighting, and the diagnostics — all of which read the
 * tolerant tree. Asking the domain keeps a half-typed document folding exactly
 * where the rest of the editor thinks its elements are.
 *
 * @param editor - Facade providing the foldable regions.
 * @returns The folding extensions.
 */
export function xmlFolding(editor: EditorFacade): Extension {
  return [
    codeFolding(),
    foldGutter(),
    foldService.of((state, lineStart, lineEnd) => {
      const region = editor.foldableAt(state.doc.toString(), lineStart, lineEnd)
      return region ? { from: region.start, to: region.end } : null
    }),
  ]
}
