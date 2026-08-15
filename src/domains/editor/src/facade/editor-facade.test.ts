import { CoreTokens, ServiceContainer, installProviders, type Registry } from '@xmled/ioc'
import type { FileSystemPort } from '@xmled/common'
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
    const container = await containerWith({ '/w/note.xml': '<note><title>Hi</title></note>' })
    const facade = container.resolve(EditorTokens.Facade)

    const document = await facade.open('/w/note.xml')
    expect(document).toMatchObject({ id: 'note', title: 'note', dirty: false })

    const outline = facade.outlineOf(document?.content ?? '')
    expect(outline[0]?.name).toBe('note')
    expect(outline[0]?.children[0]?.name).toBe('title')
  })

  it('reuses the tree of an unchanged source', async () => {
    const container = await containerWith({})
    const facade = container.resolve(EditorTokens.Facade)

    expect(facade.parse('<a />')).toBe(facade.parse('<a />'))
  })

  it('merges syntax and language diagnostics', async () => {
    const container = await containerWith({})
    const facade = container.resolve(EditorTokens.Facade)

    const found = facade.diagnose('doc', '<p>Please seperate it.<p>')

    expect(found.map((item) => item.source)).toEqual(expect.arrayContaining(['xml', 'language']))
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

    expect(container.resolve(EditorTokens.Facade).diagnose('doc', '<a />')[0]?.source).toBe('link')
  })

  it('learns the vocabulary of the documents it opens', async () => {
    const container = await containerWith({ '/w/note.xml': '<note><chapter id="c1" /></note>' })
    const facade = container.resolve(EditorTokens.Facade)
    await facade.open('/w/note.xml')

    const labels = facade
      .complete({ documentId: 'other', source: '<note><', offset: 7 })
      .map((item) => item.label)

    expect(labels).toContain('chapter')
  })

  it('saves through the repository and marks the document clean', async () => {
    const files: Record<string, string> = { '/w/note.xml': '<note />' }
    const container = await containerWith(files)
    const facade = container.resolve(EditorTokens.Facade)
    const opened = await facade.open('/w/note.xml')

    const saved = await facade.save({
      ...(opened ?? { id: '', path: '', title: '' }),
      content: '<note>edited</note>',
      version: 1,
      dirty: true,
    })

    expect(files['/w/note.xml']).toBe('<note>edited</note>')
    expect(saved.dirty).toBe(false)
  })
})
