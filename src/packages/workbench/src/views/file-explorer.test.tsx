import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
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

  it('reports a move the domain refuses instead of failing silently', async () => {
    await renderExplorer()
    const dataTransfer = fakeTransfer()

    // A folder dropped on itself: the domain refuses, and the user is told.
    dispatchDrag('dragStart', screen.getByText('notes'), dataTransfer)
    dispatchDrag('dragOver', screen.getByText('notes'), dataTransfer)
    await act(async () => {
      dispatchDrag('drop', screen.getByText('notes'), dataTransfer)
    })

    expect(await screen.findByRole('status')).toHaveTextContent('cannot be moved into itself')
  })
})
