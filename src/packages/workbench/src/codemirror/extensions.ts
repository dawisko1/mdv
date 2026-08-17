import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { autoCloseTags, xml } from '@codemirror/lang-xml'
import { bracketMatching, foldKeymap, indentOnInput, indentUnit } from '@codemirror/language'
import { lintKeymap, linter, lintGutter } from '@codemirror/lint'
import { searchKeymap } from '@codemirror/search'
import { EditorState, type Extension } from '@codemirror/state'
import {
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view'
import type { EditorFacade } from '@xmled/editor/abstractions'
import type { Preferences } from '@xmled/workspace/abstractions'
import { xmlCompletionSource } from './completion-source'
import { xmlFolding } from './folding'
import { askedToRelint, xmlLintSource } from './lint-source'
import { matchingTagHighlighter } from './matching-tag'
import { selfClosingTags } from './self-closing'
import { editorTheme } from './theme'
import { linkedTagRename } from './linked-tag-rename'

const LINT_DELAY_MS = 400

/**
 * Everything the extension set needs from the application.
 */
export interface EditorExtensionOptions {
  /** Facade providing completion, diagnostics, and tag matching. */
  readonly editor: EditorFacade
  /** Document being edited. */
  readonly documentId: string
  /** User settings driving wrapping, indentation, and the language check. */
  readonly preferences: Preferences
  /** Called on every document change. */
  readonly onChange: (content: string) => void
  /** Called whenever the caret moves. */
  readonly onCaret: (offset: number) => void
  /** Called with the middle of the visible range as it changes. */
  readonly onViewport?: (offset: number) => void
}

/**
 * Assembles the CodeMirror extension set of an XML editor.
 *
 * Auto-closing tags, auto-closing quotes, auto-indentation, highlighting, and
 * search come from CodeMirror; completion, diagnostics, and tag pairing are
 * delegated to the editor domain.
 *
 * @param options - Collaborators and settings of the editor.
 * @returns The extensions to hand to an editor state.
 */
export function buildEditorExtensions(options: EditorExtensionOptions): Extension[] {
  const { editor, documentId, preferences } = options
  return [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    dropCursor(),
    rectangularSelection(),
    EditorState.allowMultipleSelections.of(true),
    indentUnit.of(preferences.indent),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    xml(),
    // Ahead of the language's own input handling: a slash that closes an
    // element has to be read as that before `autoCloseTags` reads it as the
    // start of a closing tag. Returning false hands it straight back.
    selfClosingTags(editor),
    autoCloseTags,
    linkedTagRename(editor),
    xmlFolding(editor),
    matchingTagHighlighter(editor),
    autocompletion({ override: [xmlCompletionSource(editor, documentId)], activateOnTyping: true }),
    linter(xmlLintSource(editor, documentId, preferences.languageCheck), {
      delay: LINT_DELAY_MS,
      // Without this the linter only ever reconsiders a document that changed,
      // and a reference stops being broken when a *different* document gains
      // the anchor.
      needsRefresh: askedToRelint,
    }),
    lintGutter(),
    editorTheme(),
    preferences.wordWrap ? EditorView.lineWrapping : [],
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...completionKeymap,
      ...searchKeymap,
      ...lintKeymap,
      ...foldKeymap,
      indentWithTab,
    ]),
    changeReporter(options),
  ]
}

/** Reports document, caret and viewport changes back to the workspace. */
function changeReporter(options: EditorExtensionOptions): Extension {
  return EditorView.updateListener.of((update) => {
    if (update.docChanged) {
      options.onChange(update.state.doc.toString())
    }
    if (update.selectionSet) {
      options.onCaret(update.state.selection.main.head)
    }
    // The caret can sit still while the viewport travels the length of a file,
    // which is exactly what scrolling through a large document is (ADR 034).
    if (update.viewportChanged) {
      const { from, to } = update.view.viewport
      options.onViewport?.(Math.round((from + to) / 2))
    }
  })
}
