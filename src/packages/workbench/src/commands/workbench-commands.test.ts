import { ThemeService } from '@xmled/theme'
import type { WorkspaceFacade } from '@xmled/workspace/abstractions'
import { workbenchCommands } from './workbench-commands'

/** A workspace stub that records the preferences it was asked to store. */
function workspaceWith(theme: string): {
  facade: WorkspaceFacade
  stored: { theme?: string }[]
} {
  const stored: { theme?: string }[] = []
  const facade = {
    state: { preferences: { theme }, root: '/w' },
    updatePreferences: (patch: { theme?: string }) => {
      stored.push(patch)
      return Promise.resolve()
    },
    activeTab: () => null,
  } as unknown as WorkspaceFacade
  return { facade, stored }
}

/** Runs one command by identifier. */
function run(facade: WorkspaceFacade, id: string): void {
  const command = workbenchCommands(facade, null, undefined, new ThemeService()).find(
    (candidate) => candidate.id === id,
  )
  void command?.run()
}

describe('switching the colour scheme', () => {
  beforeAll(() => {
    // The platform says dark unless a story says otherwise.
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
    })
  })

  it('pins a scheme the theme service can actually read back', () => {
    const { facade, stored } = workspaceWith('system')

    run(facade, 'view.toggleTheme')

    // The old command wrote the bare word `dark`, which stopped being a theme
    // identifier the moment one palette carried both readings — so it was
    // stored and then silently ignored.
    const written = stored[0]?.theme ?? ''
    expect(written).toContain(':')
    expect(new ThemeService().resolve(written, true).scheme).toBe('light')
  })

  it('turns a pinned light reading back to dark', () => {
    const { facade, stored } = workspaceWith('forest-adventure:light')

    run(facade, 'view.toggleTheme')

    expect(new ThemeService().resolve(stored[0]?.theme ?? '', true).scheme).toBe('dark')
  })

  it('keeps the chosen theme when it flips the reading', () => {
    const { facade, stored } = workspaceWith('forest-adventure:light')

    run(facade, 'view.toggleTheme')

    expect(stored[0]?.theme).toBe('forest-adventure:dark')
  })

  it('offers a way back to following the platform', () => {
    const { facade, stored } = workspaceWith('forest-adventure:light')

    run(facade, 'view.systemTheme')

    expect(stored[0]?.theme).toBe('system')
  })

  it('omits the theme commands when the host paints itself', () => {
    const { facade } = workspaceWith('system')

    const ids = workbenchCommands(facade, null).map((command) => command.id)

    expect(ids).not.toContain('view.toggleTheme')
  })
})
