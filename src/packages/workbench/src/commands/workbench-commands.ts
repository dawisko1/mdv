import type { Command, WorkspaceFacade } from '@mdv/workspace/abstractions'
import type { LinkFacade } from '@mdv/link-viewer/abstractions'
import type { ThemeService } from '@mdv/theme/abstractions'

/** What the platform currently asks for, when it asks for anything. */
function prefersDark(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true
}

/**
 * Builds the commands of the workbench.
 *
 * Commands are the only description of what the application can do: the
 * palette lists them, the keyboard triggers them, and the toolbars call the
 * same facade methods they wrap.
 *
 * @param workspace - Facade every command acts on.
 * @param links - Link facade, absent when the graph is not installed.
 * @param createMissing - Creates the document a broken reference names, absent
 * when the host offers no way to write one.
 * @param themes - Theme catalogue, absent when the host paints itself.
 * @returns The commands to register.
 */
export function workbenchCommands(
  workspace: WorkspaceFacade,
  links: LinkFacade | null,
  createMissing?: (path: string) => Promise<boolean>,
  themes?: ThemeService | null,
): readonly Command[] {
  const withActiveTab = (action: (documentId: string, tabId: string) => void): (() => void) => {
    return () => {
      const tab = workspace.activeTab()
      if (tab) {
        action(tab.documentId, tab.id)
      }
    }
  }

  return [
    {
      id: 'palette.open',
      title: 'Show all commands',
      category: 'General',
      keybinding: 'Ctrl-P',
      run: () => workspace.setPaletteOpen(true),
    },
    {
      id: 'file.save',
      title: 'Save document',
      category: 'File',
      keybinding: 'Ctrl-S',
      run: withActiveTab((documentId) => void workspace.save(documentId)),
    },
    {
      id: 'file.saveAll',
      title: 'Save all documents',
      category: 'File',
      keybinding: 'Ctrl-Shift-S',
      run: () => void workspace.saveAll(),
    },
    {
      id: 'file.refresh',
      title: 'Refresh file tree',
      category: 'File',
      run: () => void workspace.refreshFiles(),
    },
    {
      id: 'editor.format',
      title: 'Format document',
      category: 'Editor',
      keybinding: 'Shift-Alt-F',
      run: withActiveTab((documentId) => workspace.format(documentId)),
    },
    {
      id: 'editor.fixAll',
      title: 'Fix all typos and warnings',
      category: 'Editor',
      keybinding: 'Shift-Alt-P',
      run: withActiveTab((documentId) => workspace.fixAll(documentId)),
    },
    {
      id: 'editor.showRaw',
      title: 'Show source only',
      category: 'Editor',
      keybinding: 'Ctrl-1',
      run: withActiveTab((_documentId, tabId) => workspace.setTabMode(tabId, 'editor')),
    },
    {
      id: 'editor.showSplit',
      title: 'Show source and preview side by side',
      category: 'Editor',
      keybinding: 'Ctrl-2',
      run: withActiveTab((_documentId, tabId) => workspace.setTabMode(tabId, 'split')),
    },
    {
      id: 'editor.showPreview',
      title: 'Show preview only',
      category: 'Editor',
      keybinding: 'Ctrl-3',
      run: withActiveTab((_documentId, tabId) => workspace.setTabMode(tabId, 'preview')),
    },
    {
      id: 'editor.togglePreview',
      title: 'Toggle preview and split',
      category: 'Editor',
      keybinding: 'Ctrl-E',
      run: withActiveTab((_documentId, tabId) => {
        const tab = workspace.activeTab()
        workspace.setTabMode(tabId, tab?.mode === 'preview' ? 'split' : 'preview')
      }),
    },
    {
      id: 'editor.toggleOutline',
      title: 'Toggle outline',
      category: 'Editor',
      keybinding: 'Ctrl-Shift-O',
      run: withActiveTab((_documentId, tabId) => {
        const tab = workspace.activeTab()
        workspace.setTabMode(tabId, tab?.mode === 'outline' ? 'editor' : 'outline')
      }),
    },
    {
      id: 'tab.close',
      title: 'Close tab',
      category: 'Editor',
      keybinding: 'Ctrl-W',
      run: withActiveTab((_documentId, tabId) => workspace.closeTab(tabId)),
    },
    {
      id: 'panel.splitRight',
      title: 'Split panel right',
      category: 'Panels',
      keybinding: 'Ctrl-\\',
      run: () => workspace.splitPanel('row'),
    },
    {
      id: 'panel.splitDown',
      title: 'Split panel down',
      category: 'Panels',
      keybinding: 'Ctrl-Shift-\\',
      run: () => workspace.splitPanel('column'),
    },
    {
      id: 'view.toggleFileTree',
      title: 'Toggle file tree',
      category: 'View',
      keybinding: 'Ctrl-B',
      run: () =>
        void workspace.updatePreferences({
          showFileTree: !workspace.state.preferences.showFileTree,
        }),
    },
    {
      id: 'view.graph',
      title: 'Open document graph',
      category: 'View',
      keybinding: 'Ctrl-G',
      // A tab rather than a panel of its own, so it can be dragged, split
      // beside a document and closed like anything else (ADR 030).
      run: () => workspace.openView('graph', 'Graph'),
    },
    {
      id: 'document.end',
      title: 'Go to the end of the document',
      category: 'Navigate',
      keybinding: 'Ctrl-Shift-End',
      // A document held a window at a time cannot be scrolled to its end: at a
      // few hundred kilobytes a page, a two-gigabyte file is thousands of
      // pages away. Addressing the position directly is the only way there
      // (ADR 034).
      run: () => void jumpTo(workspace, 1),
    },
    {
      id: 'document.start',
      title: 'Go to the start of the document',
      category: 'Navigate',
      keybinding: 'Ctrl-Shift-Home',
      run: () => void jumpTo(workspace, 0),
    },
    {
      id: 'view.search',
      title: 'Search across the workspace',
      category: 'View',
      keybinding: 'Ctrl-Shift-F',
      // A tab for the same reason the graph is one: results are worth keeping
      // beside the document being edited, and a floating panel cannot be
      // dragged, split or reopened where the user wants it (ADR 030).
      run: () => workspace.openView('search', 'Search'),
    },
    ...(themes
      ? [
          {
            id: 'view.toggleTheme',
            title: 'Toggle dark mode',
            category: 'View',
            // Pins a scheme on the theme in use. Writing the bare words
            // `light` and `dark` is what broke this: they stopped being theme
            // identifiers when a palette started carrying both readings, so
            // the preference was stored and then quietly ignored (ADR 029).
            run: () => {
              const current = themes.resolve(workspace.state.preferences.theme, prefersDark())
              const wanted = current.scheme === 'dark' ? 'light' : 'dark'
              void workspace.updatePreferences({ theme: `${current.id}:${wanted}` })
            },
          },
          {
            id: 'view.systemTheme',
            title: 'Follow the system colour scheme',
            category: 'View',
            run: () => void workspace.updatePreferences({ theme: 'system' }),
          },
        ]
      : []),
    ...(links
      ? [
          {
            id: 'links.reindex',
            title: 'Rebuild document graph',
            category: 'Links',
            run: () => void links.indexWorkspace(workspace.state.root),
          },
        ]
      : []),
    ...(links && createMissing
      ? [
          {
            id: 'links.createMissing',
            title: 'Create documents missing from references',
            category: 'Links',
            // Deliberately its own command rather than part of fix-all: that
            // button is a single undoable text edit, and writing a file is not
            // undone by an editor's undo stack (ADR 022).
            run: async () => {
              for (const node of links.graph().nodes.filter((candidate) => candidate.missing)) {
                await createMissing(node.path)
              }
            },
          },
        ]
      : []),
  ]
}

/**
 * Moves the active document's window to a fraction of the whole.
 *
 * Does nothing for a document held whole, where the editor's own navigation
 * already reaches both ends.
 *
 * @param workspace - Facade owning the buffers.
 * @param fraction - Position in the document, from zero to one.
 */
async function jumpTo(workspace: WorkspaceFacade, fraction: number): Promise<void> {
  const tab = workspace.activeTab()
  if (tab && tab.documentId !== '') {
    await workspace.revealFraction(tab.documentId, fraction)
  }
}
