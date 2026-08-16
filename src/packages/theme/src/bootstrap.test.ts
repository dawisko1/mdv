import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defaultTheme, resolveTheme, themeVariables } from '@xmled/theme'

/**
 * The stylesheet carries the default theme so the window is never unstyled
 * before the first paint, and so a Storybook story rendered without a
 * container still looks like the product. That makes it a copy of values the
 * theme package owns, and a copy drifts — which is exactly how the palette
 * stopped reaching the workbench the first time.
 */
const tokens = readFileSync(
  join(__dirname, '..', '..', 'ui', 'src', 'styles', 'tokens.css'),
  'utf8',
)

/** Reads one custom property out of the stylesheet's `:root` block. */
function declared(name: string): string | null {
  const found = new RegExp(`${name}:\\s*([^;]+);`).exec(tokens)
  return found?.[1]?.trim().toLowerCase() ?? null
}

describe('the stylesheet bootstrap', () => {
  const resolved = themeVariables(resolveTheme(defaultTheme, 'dark'))
  const roles = Object.keys(resolved).filter(
    (name) => name.startsWith('--xm-role-') && !name.endsWith('-rgb'),
  )

  it.each(roles)('declares %s as the theme resolves it', (name) => {
    expect(declared(name)).toBe(resolved[name]?.toLowerCase())
  })

  it('agrees on every channel set it chose to carry', () => {
    // The bootstrap carries only the channels something actually reads, but
    // whatever it carries has to be the same colour as the role beside it.
    const carried = Object.keys(resolved).filter(
      (name) => name.endsWith('-rgb') && declared(name) !== null,
    )

    expect(carried.length).toBeGreaterThan(0)
    for (const name of carried) {
      expect(declared(name)).toBe(resolved[name]?.toLowerCase())
    }
  })

  it('leaves the old names pointing at the roles rather than at literals', () => {
    // Aliases are `var(--xm-role-*)` in the stylesheet, so there is one place
    // to correct when a role changes.
    expect(declared('--xm-bg')).toBe('var(--xm-role-ground)')
    expect(declared('--xm-accent')).toBe('var(--xm-role-focus)')
  })

  it('carries no second palette that would win over the applied theme', () => {
    // A `[data-theme]` block redeclaring these on a descendant beats the
    // inherited values for that subtree; that is the bug this guards.
    expect(tokens).not.toContain('[data-theme=')
    expect(tokens).not.toContain('prefers-color-scheme')
  })
})
