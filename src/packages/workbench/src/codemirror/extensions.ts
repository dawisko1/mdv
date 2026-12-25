import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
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
  highlightSpecialChars,
  keymap,
  rectangularSelection,
} from '@codemirror/view'
import type { EditorFacade } from '@mdv/editor/abstractions'
import type { Preferences } from '@mdv/workspace/abstractions'
import { markdownCompletionSource } from './completion-source'
import { documentLineNumbers } from './document-lines'
import { documentNavigation, documentSearchKey } from './document-navigation'
import { markdownFolding } from './folding'
import { askedToRelint, markdownLintSource } from './lint-source'
import { matchingPairHighlighter } from './matching-pair'
import { listContinuation } from './list-continuation'
import { markdownCommands } from './markdown-commands'
import { keepLineEndings, textOf, textOffsetOf } from './line-endings'
import { editorTheme } from './theme'

const LINT_DELAY_MS = 400

/**
 * Everything the extension set needs from the application.
 */
export interface EditorExtensionOptions {
  /** Facade providing completion, diagnostics, and fence matching. */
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
  /** True when the editor holds a window of a larger document. */
  readonly partial?: boolean
  /**
   * Document line the held text begins on.
   *
   * Absent for a document held whole, where the first line really is the
   * first, and for a window the line count has not reached yet (ADR 036).
   */
  readonly firstLine?: number
  /**
   * Opens the search made for a document the editor is not holding all of.
   *
   * Absent for a document held whole, where CodeMirror's own search sees
   * everything there is and is the better tool.
   */
  readonly onFind?: () => void
  /**
   * Moves the held window to a fraction of the document.
   *
   * Absent for a host that does not window anything, in which case the
   * document-wide movement keys keep CodeMirror's own meaning.
   */
  readonly onJump?: (fraction: number) => void
  /** Text the editor opens with, read for the line endings it uses. */
  readonly content: string
}

/**
 * Assembles the CodeMirror extension set of a Markdown editor.
 *
 * Auto-closing brackets, highlighting (code blocks in their own language), and
 * search come from CodeMirror; completion, diagnostics, folding, fence pairing
 * and list continuation are delegated to the editor domain.
 *
 * @param options - Collaborators and settings of the editor.
 * @returns The extensions to hand to an editor state.
 */
export function buildEditorExtensions(options: EditorExtensionOptions): Extension[] {
  const { editor, documentId, preferences } = options
  return [
    keepLineEndings(options.content),
    documentLineNumbers(options.firstLine, options.partial === true),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    // A zero-width space in front of a `#` is why it is not a heading: show it.
    highlightSpecialChars(),
    history(),
    drawSelection(),
    dropCursor(),
    rectangularSelection(),
    EditorState.allowMultipleSelections.of(true),
    indentUnit.of(preferences.indent),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    // The language's own keymap is left out: what Enter does in a list is the
    // domain's decision, made in `listContinuation` below.
    markdown({ base: markdownLanguage, codeLanguages: languages, addKeymap: false }),
    listContinuation(editor),
    markdownCommands(),
    markdownFolding(editor),
    matchingPairHighlighter(editor),
    autocompletion({
      override: [markdownCompletionSource(editor, documentId)],
      activateOnTyping: true,
    }),
    linter(markdownLintSource(editor, documentId, preferences.languageCheck, options.partial), {
      delay: LINT_DELAY_MS,
      // Without this the linter only ever reconsiders a document that changed,
      // and a reference stops being broken when a *different* document gains
      // the anchor.
      needsRefresh: askedToRelint,
    }),
    lintGutter(),
    editorTheme(),
    preferences.wordWrap ? EditorView.lineWrapping : [],
    // Above the default keymap, so that on a windowed document the keys that
    // mean "the whole document" reach the whole document (ADR 034).
    documentNavigation(options.partial === true, options.onJump),
    // Handed over rather than left in place: CodeMirror's search searches the
    // text it has, and on a window that is a fraction of the file — so it
    // answers "no matches" about documents full of them (ADR 036).
    documentSearchKey(options.partial === true, options.onFind),
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...completionKeymap,
      // Only when the editor holds the whole document. A search that can only
      // see the window is worse than none: its answer looks like the truth.
      ...(options.partial === true ? [] : searchKeymap),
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
      options.onChange(textOf(update.state))
    }
    if (update.selectionSet) {
      // Converted on the way out: the workspace measures the caret against the
      // text as it is stored, where a Windows line break costs two characters
      // and not the one the editor counts.
      options.onCaret(textOffsetOf(update.state, update.state.selection.main.head))
    }
    // The caret can sit still while the viewport travels the length of a file,
    // which is exactly what scrolling through a large document is (ADR 034).
    if (update.viewportChanged) {
      const { from, to } = update.view.viewport
      options.onViewport?.(Math.round((from + to) / 2))
    }
  })
}
