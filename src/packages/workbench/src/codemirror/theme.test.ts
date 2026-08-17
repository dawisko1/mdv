import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { editorTheme } from './theme'

/**
 * Reads the rules the editor theme installs.
 *
 * CodeMirror compiles a theme into a stylesheet attached to the document, so
 * the rendered rules are the only honest place to check what a selector was
 * actually given.
 */
function rulesOf(): string {
  const host = document.createElement('div')
  document.body.append(host)
  const view = new EditorView({
    parent: host,
    state: EditorState.create({ doc: '<a />', extensions: [editorTheme()] }),
  })
  const sheets = [...document.styleSheets]
  const text = sheets
    .flatMap((sheet) => {
      try {
        return [...sheet.cssRules].map((rule) => rule.cssText)
      } catch {
        return []
      }
    })
    .join('\n')
  view.destroy()
  host.remove()
  return text
}

/** Every rule the theme installs for a selector, ignoring CodeMirror's own. */
function ours(rules: string, selector: string): string[] {
  return rules.split('\n').filter((rule) => rule.includes(selector) && rule.includes('--xm-'))
}

describe('what the editor is painted with', () => {
  it('draws the caret with a colour chosen for reading', () => {
    // `drawSelection` hides the native caret and draws a border instead, so
    // setting `caret-color` alone left the cursor at the library's default
    // black — invisible against a dark ground.
    const cursor = ours(rulesOf(), '.cm-cursor')

    expect(cursor.length).toBeGreaterThan(0)
    expect(cursor.join('\n')).toContain('--xm-role-reading')
  })

  it('keeps the active line translucent, so a selection on it shows through', () => {
    // Selection is painted in a layer beneath the line. An opaque active line
    // hid every selection made on the one line most likely to be selected.
    const activeLine = ours(rulesOf(), '.cm-activeLine')

    expect(activeLine.length).toBeGreaterThan(0)
    expect(activeLine.join('\n')).toMatch(/--xm-role-hover-rgb\)\s*\/\s*35%/)
  })

  it('paints selection in a different role from the active line', () => {
    const rules = rulesOf()

    const selection = ours(rules, '.cm-selectionBackground').join('\n')
    expect(selection).toContain('--xm-role-focus-rgb')
    expect(selection).not.toContain('--xm-role-hover-rgb')
  })
})
