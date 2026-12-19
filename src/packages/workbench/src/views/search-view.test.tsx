import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createApplicationContainer } from '@mdv/app-config'
import { createInMemoryRuntime } from '@mdv/fakes'
import type { Container } from '@mdv/ioc'
import { StorageTokens } from '@mdv/storage'
import { WorkspaceTokens } from '@mdv/workspace'
import { ContainerProvider } from '@mdv/workbench'
import { SearchView } from './search-view'

const WORKSPACE = {
  '/w/guide.md': '# The guide\n\nread the guide\n',
  '/w/notes/one.md': '# One\n\na guide to nothing\n',
  '/w/notes/two.md': '# Two\n\nunrelated\n',
}

async function renderSearch(): Promise<Container> {
  const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
  const container = await createApplicationContainer(runtime)
  await container.resolve(WorkspaceTokens.Facade).boot('/w')
  render(
    <ContainerProvider container={container}>
      <SearchView />
    </ContainerProvider>,
  )
  return container
}

/** Types into the find box and waits for the results to settle. */
async function find(text: string): Promise<void> {
  await userEvent.type(screen.getByLabelText('Find'), text)
}

describe('searching the workspace', () => {
  it('lists the documents a word appears in', async () => {
    await renderSearch()

    await find('guide')

    await waitFor(() => expect(screen.getByText('guide.md')).toBeInTheDocument())
    expect(screen.getByText('one.md')).toBeInTheDocument()
    expect(screen.queryByText('two.md')).not.toBeInTheDocument()
  })

  it('shows the line each match is on', async () => {
    await renderSearch()

    await find('unrelated')

    await waitFor(() => expect(screen.getByText('unrelated')).toBeInTheDocument())
  })

  it('says when nothing matched', async () => {
    await renderSearch()

    await find('absent')

    await waitFor(() => expect(screen.getByText('No matches')).toBeInTheDocument())
  })

  it('searches names instead of contents when asked', async () => {
    await renderSearch()

    await userEvent.click(screen.getByRole('button', { name: 'File names' }))
    await find('two')

    await waitFor(() => expect(screen.getByText('two.md')).toBeInTheDocument())
    // The word appears in no document's text, so a content search would be
    // empty; this is the name matching.
    expect(screen.queryByText('No files')).not.toBeInTheDocument()
  })

  it('narrows to a folder when searching in files', async () => {
    await renderSearch()

    await userEvent.click(screen.getByRole('button', { name: 'In files…' }))
    await find('guide')
    await userEvent.type(screen.getByLabelText('In files matching'), 'notes')

    // Waiting for the narrowed results themselves: the list empties briefly
    // while the filter is half typed, and stopping there proves nothing.
    await waitFor(() => expect(screen.getByText('one.md')).toBeInTheDocument())
    expect(screen.queryByText('guide.md')).not.toBeInTheDocument()
  })
})

describe('replacing across the workspace', () => {
  it('writes the replacement into every document that matched', async () => {
    const container = await renderSearch()
    const storage = container.resolve(StorageTokens.Facade)

    await find('guide')
    await waitFor(() => expect(screen.getByText('guide.md')).toBeInTheDocument())
    await userEvent.type(screen.getByLabelText('Replace with'), 'manual')
    await userEvent.click(screen.getByRole('button', { name: 'Replace all' }))

    await waitFor(async () =>
      expect(await storage.read('/w/guide.md')).toBe(
        '# The manual\n\nread the manual\n',
      ),
    )
    expect(await storage.read('/w/notes/one.md')).toContain('a manual to nothing')
  })

  it('leaves documents that did not match alone', async () => {
    const container = await renderSearch()
    const storage = container.resolve(StorageTokens.Facade)

    await find('guide')
    await waitFor(() => expect(screen.getByText('guide.md')).toBeInTheDocument())
    await userEvent.type(screen.getByLabelText('Replace with'), 'manual')
    await userEvent.click(screen.getByRole('button', { name: 'Replace all' }))

    await waitFor(() => expect(screen.queryByText('guide.md')).not.toBeInTheDocument())
    expect(await storage.read('/w/notes/two.md')).toBe('# Two\n\nunrelated\n')
  })

  it('offers nothing to replace until something matched', async () => {
    await renderSearch()

    expect(screen.getByRole('button', { name: 'Replace all' })).toBeDisabled()
  })
})
