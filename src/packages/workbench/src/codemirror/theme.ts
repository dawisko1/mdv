import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import type { Extension } from '@codemirror/state'

/**
 * Colors of the editor chrome, expressed with the design tokens so that the
 * editor follows the application theme without a second palette.
 */
const chrome = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--xm-text)',
    backgroundColor: 'var(--xm-bg-raised)',
    fontSize: 'var(--xm-editor-font-size, 14px)',
  },
  '.cm-content': {
    fontFamily: 'var(--xm-font-mono)',
    padding: '8px 0',
    caretColor: 'var(--xm-accent)',
  },
  '.cm-scroller': { fontFamily: 'var(--xm-font-mono)', lineHeight: '1.6' },
  '.cm-gutters': {
    backgroundColor: 'var(--xm-bg-raised)',
    color: 'var(--xm-text-muted)',
    border: 'none',
  },
  // Translucent on purpose. CodeMirror paints selection in a layer beneath the
  // line, so an opaque active line hid every selection made on it — the one
  // line the user is most likely to be selecting on.
  '.cm-activeLine': { backgroundColor: 'rgb(var(--xm-role-hover-rgb) / 35%)' },
  '.cm-activeLineGutter': { backgroundColor: 'rgb(var(--xm-role-hover-rgb) / 35%)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'rgb(var(--xm-role-focus-rgb) / 38%)',
  },
  // `drawSelection` hides the native caret and draws this border instead, so
  // `caret-color` alone left the cursor at the library's default black —
  // invisible against a dark ground.
  '.cm-cursor, .cm-dropCursor': {
    borderLeft: '2px solid var(--xm-role-reading)',
  },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--xm-role-reading)' },
  '.cm-matching-tag': {
    backgroundColor: 'var(--xm-bg-active)',
    borderBottom: '1px solid var(--xm-accent)',
  },
  '.cm-tooltip': {
    border: '1px solid var(--xm-border)',
    borderRadius: 'var(--xm-radius-md)',
    backgroundColor: 'var(--xm-bg-raised)',
    color: 'var(--xm-text)',
  },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: 'var(--xm-accent)',
    color: 'var(--xm-accent-contrast)',
  },
  '.cm-lintRange-warning': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--xm-warning)',
    textUnderlineOffset: '3px',
  },
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--xm-danger)',
    textUnderlineOffset: '3px',
  },
})

/**
 * Token colors of the XML grammar.
 */
const syntax = HighlightStyle.define([
  { tag: tags.tagName, color: 'var(--xm-accent)' },
  { tag: tags.angleBracket, color: 'var(--xm-text-muted)' },
  { tag: tags.attributeName, color: 'var(--xm-success)' },
  { tag: tags.attributeValue, color: 'var(--xm-warning)' },
  { tag: tags.comment, color: 'var(--xm-text-muted)', fontStyle: 'italic' },
  { tag: tags.processingInstruction, color: 'var(--xm-text-muted)' },
  { tag: tags.content, color: 'var(--xm-text)' },
])

/**
 * Builds the editor theme.
 *
 * @returns The chrome and syntax highlighting extensions.
 */
export function editorTheme(): Extension {
  return [chrome, syntaxHighlighting(syntax)]
}
