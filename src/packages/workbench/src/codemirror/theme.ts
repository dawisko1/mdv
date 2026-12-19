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
  '.cm-matching-pair': {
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
 * Token colors of the Markdown grammar, code blocks included.
 */
const syntax = HighlightStyle.define([
  { tag: tags.heading1, color: 'var(--xm-accent)', fontWeight: '700', fontSize: '1.25em' },
  { tag: tags.heading2, color: 'var(--xm-accent)', fontWeight: '700', fontSize: '1.15em' },
  {
    tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6],
    color: 'var(--xm-accent)',
    fontWeight: '700',
  },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: [tags.link, tags.url], color: 'var(--xm-success)' },
  { tag: tags.monospace, color: 'var(--xm-warning)' },
  { tag: tags.quote, color: 'var(--xm-text-muted)', fontStyle: 'italic' },
  {
    tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
    color: 'var(--xm-text-muted)',
  },
  { tag: tags.list, color: 'var(--xm-accent)' },
  { tag: tags.comment, color: 'var(--xm-text-muted)', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.tagName], color: 'var(--xm-accent)' },
  { tag: [tags.string, tags.attributeValue], color: 'var(--xm-warning)' },
  { tag: [tags.number, tags.bool, tags.atom], color: 'var(--xm-success)' },
  { tag: [tags.propertyName, tags.attributeName], color: 'var(--xm-success)' },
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
