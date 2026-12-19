import { CoreTokens, ServiceContainer, installProviders, type Registry } from '@mdv/ioc'
import type { FileSystemPort } from '@mdv/common'
import { EditorTokens } from '../tokens'
import { EditorServiceProvider } from '../provider'
import type { DiagnosticProvider } from '../contracts'

function memoryFiles(files: Record<string, string>): FileSystemPort {
  return {
    read: async (path) => files[path] ?? '',
    write: async (path, contents) => {
      files[path] = contents
    },
    list: async () =>
      Object.keys(files).map((path) => ({
        path,
        name: path.split('/').pop() ?? path,
        directory: false,
      })),
    exists: async (path) => path in files,
  }
}

async function containerWith(files: Record<string, string>): Promise<ServiceContainer> {
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, memoryFiles(files))
  await installProviders(container, [new EditorServiceProvider({ workspaceRoot: '/w' })])
  return container
}

describe('EditorFacade', () => {
  it('exposes the whole editing surface through one abstraction', async () => {
    const container = await containerWith({ '/w/note.md': '# Note\n\n## Title\n\nHi.\n' })
    const facade = container.resolve(EditorTokens.Facade)

    const document = await facade.open('/w/note.md')
    expect(document).toMatchObject({ id: 'note', title: 'note', dirty: false })

    const outline = facade.outlineOf(document?.content ?? '')
    expect(outline[0]?.name).toBe('Note')
    expect(outline[0]?.children[0]?.name).toBe('Title')
  })

  it('reuses the tree of an unchanged source', async () => {
    const container = await containerWith({})
    const facade = container.resolve(EditorTokens.Facade)

    expect(facade.parse('# A')).toBe(facade.parse('# A'))
  })

  it('merges syntax and language diagnostics', async () => {
    const container = await containerWith({})
    const facade = container.resolve(EditorTokens.Facade)

    const found = facade.diagnose('doc', 'Please seperate it.\n\n```\nopen')

    expect(found.map((item) => item.source)).toEqual(
      expect.arrayContaining(['markdown', 'language']),
    )
  })

  it('lets another domain contribute diagnostics through the registry', async () => {
    const container = await containerWith({})
    const contributed: DiagnosticProvider = {
      id: 'test',
      provide: () => [
        {
          message: 'from another domain',
          range: { start: 0, end: 1 },
          severity: 'info',
          source: 'link',
        },
      ],
    }
    container
      .resolve<Registry<DiagnosticProvider>>(EditorTokens.DiagnosticProviders)
      .add(contributed)

    expect(container.resolve(EditorTokens.Facade).diagnose('doc', '# A')[0]?.source).toBe('link')
  })

  it('learns the vocabulary of the documents it opens', async () => {
    const container = await containerWith({ '/w/note.md': 'Filed under #research.\n' })
    const facade = container.resolve(EditorTokens.Facade)
    await facade.open('/w/note.md')

    const labels = facade
      .complete({ documentId: 'other', source: 'See #res', offset: 8 })
      .map((item) => item.label)

    expect(labels).toContain('research')
  })

  it('renders a document for the preview, links resolved', async () => {
    const container = await containerWith({})
    const facade = container.resolve(EditorTokens.Facade)

    const html = facade.render('# Hello\n\nSee [[guide#Intro]].\n', 'note')

    expect(html).toContain('<h1 id="hello">Hello</h1>')
    expect(html).toContain('data-mdv-document="guide"')
    expect(html).toContain('data-mdv-anchor="intro"')
  })

  it('saves through the repository and marks the document clean', async () => {
    const files: Record<string, string> = { '/w/note.md': '# Note\n' }
    const container = await containerWith(files)
    const facade = container.resolve(EditorTokens.Facade)
    const opened = await facade.open('/w/note.md')

    const saved = await facade.save({
      ...(opened ?? { id: '', path: '', title: '' }),
      content: '# Note\n\nEdited.\n',
      version: 1,
      dirty: true,
    })

    expect(files['/w/note.md']).toBe('# Note\n\nEdited.\n')
    expect(saved.dirty).toBe(false)
  })
})
