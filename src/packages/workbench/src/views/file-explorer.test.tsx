import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { NotificationTokens } from '@xmled/notifications'
import { StorageTokens } from '@xmled/storage'
import { WorkspaceTokens } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import { FileExplorer } from './file-explorer'

const WORKSPACE = {
  '/w/guide.xml': '<guide />',
  '/w/notes/one.xml': '<one />',
}

async function renderExplorer(): Promise<Container> {
  const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
  const container = await createApplicationContainer(runtime)
  await container.resolve(WorkspaceTokens.Facade).boot('/w')
  render(
    <ContainerProvider container={container}>
      <FileExplorer />
    </ContainerProvider>,
  )
  await screen.findByText('guide.xml')
  return container
}

/** A `DataTransfer` good enough for the handlers under test. */
function fakeTransfer(): DataTransfer {
  const entries = new Map<string, string>()
  return {
    get types(): string[] {
      return [...entries.keys()]
    },
    setData: (format: string, value: string) => entries.set(format, value),
    getData: (format: string) => entries.get(format) ?? '',
    dropEffect: 'none',
    effectAllowed: 'none',
  } as unknown as DataTransfer
}

/** Dispatches a drag event carrying its payload. */
function dispatchDrag(
  type: 'dragStart' | 'dragOver' | 'drop',
  element: HTMLElement,
  dataTransfer: DataTransfer,
): void {
  const event = createEvent[type](element, {})
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer, configurable: true })
  fireEvent(element, event)
}

/** Opens the context menu on a row. */
function openMenu(label: string): void {
  fireEvent.contextMenu(screen.getByText(label))
}

describe('managing the workspace from the file tree', () => {
  it('creates a file where the user asked for one', async () => {
    const container = await renderExplorer()
    const storage = container.resolve(StorageTokens.Facade)

    openMenu('notes')
    await userEvent.click(screen.getByRole('menuitem', { name: 'New file…' }))
    await userEvent.type(screen.getByLabelText('Name'), 'fresh.xml')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(screen.getByText('fresh.xml')).toBeInTheDocument())
    expect(await storage.exists('/w/notes/fresh.xml')).toBe(true)
  })

  it('gives a new file a root element, so it opens as valid markup', async () => {
    const container = await renderExplorer()
    const storage = container.resolve(StorageTokens.Facade)

    openMenu('notes')
    await userEvent.click(screen.getByRole('menuitem', { name: 'New file…' }))
    await userEvent.type(screen.getByLabelText('Name'), 'fresh.xml')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() => expect(screen.getByText('fresh.xml')).toBeInTheDocument())
    expect(await storage.read('/w/notes/fresh.xml')).toContain('<fresh>')
  })

  it('creates a folder', async () => {
    const container = await renderExplorer()

    openMenu('notes')
    await userEvent.click(screen.getByRole('menuitem', { name: 'New folder…' }))
    await userEvent.type(screen.getByLabelText('Name'), 'archive')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() =>
      expect(container.resolve(StorageTokens.Facade).exists('/w/notes/archive')).resolves.toBe(
        true,
      ),
    )
  })

  it('keeps the dialog open and explains a name it cannot use', async () => {
    await renderExplorer()

    openMenu('notes')
    await userEvent.click(screen.getByRole('menuitem', { name: 'New file…' }))
    await userEvent.type(screen.getByLabelText('Name'), 'one.xml')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
    expect(screen.getByLabelText('Name')).toHaveValue('one.xml')
  })

  it('renames a file', async () => {
    const container = await renderExplorer()

    openMenu('guide.xml')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename…' }))
    await userEvent.clear(screen.getByLabelText('Name'))
    await userEvent.type(screen.getByLabelText('Name'), 'manual.xml')
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))

    await waitFor(() => expect(screen.getByText('manual.xml')).toBeInTheDocument())
    expect(await container.resolve(StorageTokens.Facade).exists('/w/guide.xml')).toBe(false)
  })

  it('deletes a file', async () => {
    const container = await renderExplorer()

    openMenu('guide.xml')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByText('guide.xml')).not.toBeInTheDocument())
    expect(await container.resolve(StorageTokens.Facade).exists('/w/guide.xml')).toBe(false)
  })

  it('creates a folder in the root from the toolbar', async () => {
    const container = await renderExplorer()

    // The toolbar offered a new file but no new folder, so the only way to make
    // one was to right-click a folder that already existed.
    await userEvent.click(screen.getByRole('button', { name: 'New folder in the workspace root' }))
    await userEvent.type(screen.getByLabelText('Name'), 'drafts')
    await userEvent.click(screen.getByRole('button', { name: 'Create' }))

    await waitFor(() =>
      expect(container.resolve(StorageTokens.Facade).exists('/w/drafts')).resolves.toBe(true),
    )
  })

  it('moves a file back to the root when dropped below the tree', async () => {
    const container = await renderExplorer()
    const storage = container.resolve(StorageTokens.Facade)
    const dataTransfer = fakeTransfer()
    const root = screen.getByLabelText('Workspace root')

    // The tree lists the root's *children*, so the root itself has no row:
    // anything dragged into a folder could never be dragged back out.
    dispatchDrag('dragStart', screen.getByText('one.xml'), dataTransfer)
    dispatchDrag('dragOver', root, dataTransfer)
    await act(async () => {
      dispatchDrag('drop', root, dataTransfer)
    })

    await waitFor(() => expect(storage.exists('/w/one.xml')).resolves.toBe(true))
    expect(await storage.exists('/w/notes/one.xml')).toBe(false)
  })

  it('offers both operations for a file, so a folder may accept the move', async () => {
    await renderExplorer()
    const dataTransfer = fakeTransfer()

    dispatchDrag('dragStart', screen.getByText('guide.xml'), dataTransfer)

    // jsdom does not enforce it, but a browser refuses a `move` drop outright
    // when the source advertises `copy` alone: not-allowed, and no drop event.
    expect(dataTransfer.effectAllowed).toBe('copyMove')
  })

  it('offers only a move for a folder, which cannot be opened in a panel', async () => {
    await renderExplorer()
    const dataTransfer = fakeTransfer()

    dispatchDrag('dragStart', screen.getByText('notes'), dataTransfer)

    expect(dataTransfer.effectAllowed).toBe('move')
  })

  it('moves a file into the folder it was dropped on', async () => {
    const container = await renderExplorer()
    const storage = container.resolve(StorageTokens.Facade)
    const dataTransfer = fakeTransfer()

    dispatchDrag('dragStart', screen.getByText('guide.xml'), dataTransfer)
    dispatchDrag('dragOver', screen.getByText('notes'), dataTransfer)
    await act(async () => {
      dispatchDrag('drop', screen.getByText('notes'), dataTransfer)
    })

    await waitFor(() => expect(storage.exists('/w/notes/guide.xml')).resolves.toBe(true))
    expect(await storage.exists('/w/guide.xml')).toBe(false)
  })

  it('raises a notification when the domain refuses a move', async () => {
    const container = await renderExplorer()
    const centre = container.resolve(NotificationTokens.Centre)
    const dataTransfer = fakeTransfer()

    // A folder dropped on itself: the domain refuses, and the user is told —
    // through the notification centre, so every edge reports it its own way.
    dispatchDrag('dragStart', screen.getByText('notes'), dataTransfer)
    dispatchDrag('dragOver', screen.getByText('notes'), dataTransfer)
    await act(async () => {
      dispatchDrag('drop', screen.getByText('notes'), dataTransfer)
    })

    await waitFor(() => expect(centre.current).toHaveLength(1))
    expect(centre.current[0]).toMatchObject({
      tone: 'warning',
      title: 'Could not move that',
      code: 'STORAGE',
    })
    expect(centre.current[0]?.detail).toContain('cannot be moved into itself')
  })

  it('raises a notification when a delete is refused', async () => {
    const container = await renderExplorer()
    const centre = container.resolve(NotificationTokens.Centre)
    const storage = container.resolve(StorageTokens.Facade)
    await storage.remove({ path: '/w/guide.xml' }, 'file')

    // The row is still on screen until the tree refreshes, so deleting it
    // again is the ordinary "someone else got there first" case.
    openMenu('guide.xml')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))

    await waitFor(() => expect(centre.current).toHaveLength(1))
    expect(centre.current[0]).toMatchObject({ tone: 'danger', title: 'Could not delete that' })
  })
})

describe('resizing the file tree', () => {
  it('takes its width from the preference', async () => {
    const container = await renderExplorer()
    await container.resolve(WorkspaceTokens.Facade).updatePreferences({ fileTreeWidth: 320 })

    await waitFor(() =>
      expect(screen.getByLabelText('Workspace root').closest('[class*="explorer"]')).toHaveStyle({
        '--xm-file-tree-width': '320px',
      }),
    )
  })
})
