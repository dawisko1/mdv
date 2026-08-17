import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { StorageTokens } from '@xmled/storage'
import { WorkspaceTokens } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import { SearchView } from './search-view'

const WORKSPACE = {
  '/w/guide.xml': '<guide>\n  <para>read the guide</para>\n</guide>',
  '/w/notes/one.xml': '<one>\n  <para>a guide to nothing</para>\n</one>',
  '/w/notes/two.xml': '<two>\n  <para>unrelated</para>\n</two>',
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

    await waitFor(() => expect(screen.getByText('guide.xml')).toBeInTheDocument())
    expect(screen.getByText('one.xml')).toBeInTheDocument()
    expect(screen.queryByText('two.xml')).not.toBeInTheDocument()
  })

  it('shows the line each match is on', async () => {
    await renderSearch()

    await find('unrelated')

    await waitFor(() => expect(screen.getByText('<para>unrelated</para>')).toBeInTheDocument())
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

    await waitFor(() => expect(screen.getByText('two.xml')).toBeInTheDocument())
    // The word appears in no document's text, so a content search would be
    // empty; this is the name matching.
    expect(screen.queryByText('No files')).not.toBeInTheDocument()
  })

  it('narrows to a folder when searching in files', async () => {
    await renderSearch()

    await userEvent.click(screen.getByRole('button', { name: 'In files…' }))
    await find('para')
    await userEvent.type(screen.getByLabelText('In files matching'), 'notes')

    // Waiting for the narrowed results themselves: the list empties briefly
    // while the filter is half typed, and stopping there proves nothing.
    await waitFor(() => expect(screen.getByText('one.xml')).toBeInTheDocument())
    expect(screen.queryByText('guide.xml')).not.toBeInTheDocument()
  })
})

describe('replacing across the workspace', () => {
  it('writes the replacement into every document that matched', async () => {
    const container = await renderSearch()
    const storage = container.resolve(StorageTokens.Facade)

    await find('guide')
    await waitFor(() => expect(screen.getByText('guide.xml')).toBeInTheDocument())
    await userEvent.type(screen.getByLabelText('Replace with'), 'manual')
    await userEvent.click(screen.getByRole('button', { name: 'Replace all' }))

    await waitFor(async () =>
      expect(await storage.read('/w/guide.xml')).toBe(
        '<manual>\n  <para>read the manual</para>\n</manual>',
      ),
    )
    expect(await storage.read('/w/notes/one.xml')).toContain('a manual to nothing')
  })

  it('leaves documents that did not match alone', async () => {
    const container = await renderSearch()
    const storage = container.resolve(StorageTokens.Facade)

    await find('guide')
    await waitFor(() => expect(screen.getByText('guide.xml')).toBeInTheDocument())
    await userEvent.type(screen.getByLabelText('Replace with'), 'manual')
    await userEvent.click(screen.getByRole('button', { name: 'Replace all' }))

    await waitFor(() => expect(screen.queryByText('guide.xml')).not.toBeInTheDocument())
    expect(await storage.read('/w/notes/two.xml')).toBe('<two>\n  <para>unrelated</para>\n</two>')
  })

  it('offers nothing to replace until something matched', async () => {
    await renderSearch()

    expect(screen.getByRole('button', { name: 'Replace all' })).toBeDisabled()
  })
})
