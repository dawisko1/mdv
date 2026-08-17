import { HttpStorageDriver, type DocumentApi } from './http-storage-driver'

/**
 * A backend that stores what it is given.
 *
 * The point of the fake is that it is faithful about the one thing that broke:
 * it hands paths back exactly as they were sent, so a driver that writes an
 * absolute path and reads a relative one cannot pass.
 */
class FakeBackend implements DocumentApi {
  public readonly stored = new Map<string, { path: string; title: string; content: string }>()

  public async documents(): Promise<readonly { readonly id: string; readonly path: string }[]> {
    return [...this.stored.entries()].map(([id, document]) => ({ id, path: document.path }))
  }

  public async document(id: string): Promise<{ readonly content: string }> {
    const found = this.stored.get(id)
    if (!found) {
      throw new Error(`No document ${id}`)
    }
    return { content: found.content }
  }

  public async saveDocument(
    id: string,
    input: { readonly path: string; readonly title: string; readonly content: string },
  ): Promise<unknown> {
    this.stored.set(id, { ...input })
    return input
  }

  public async deleteDocument(id: string): Promise<unknown> {
    this.stored.delete(id)
    return null
  }
}

function driver(): { driver: HttpStorageDriver; backend: FakeBackend } {
  const backend = new FakeBackend()
  return { driver: new HttpStorageDriver(backend, { root: '/workspace' }), backend }
}

/** Names of the children the driver reports for a folder. */
async function namesIn(subject: HttpStorageDriver, path: string): Promise<string[]> {
  return (await subject.list(path)).map((node) => node.name)
}

describe('writing a document through the API', () => {
  it('lists a document it has just written', async () => {
    const { driver: subject } = driver()

    await subject.write('/workspace/fresh.xml', '<fresh />')

    // The regression: the write sent an absolute path while the listing joined
    // what came back onto the root again, so the document landed outside the
    // prefix its own listing searched. Nothing failed — the file just never
    // appeared, which is exactly what the user saw.
    expect(await namesIn(subject, '/workspace')).toEqual(['fresh.xml'])
  })

  it('stores the path relative to the workspace root', async () => {
    const { driver: subject, backend } = driver()

    await subject.write('/workspace/notes/one.xml', '<one />')

    expect([...backend.stored.values()][0]?.path).toBe('notes/one.xml')
  })

  it('gives a nested document an identifier that survives a URL segment', async () => {
    const { driver: subject, backend } = driver()

    await subject.write('/workspace/notes/one.xml', '<one />')

    // An identifier travels as one path segment, so a separator in it would be
    // mangled in transit and refused by the domain on arrival.
    expect([...backend.stored.keys()][0]).not.toContain('/')
  })

  it('reads back what it wrote', async () => {
    const { driver: subject } = driver()

    await subject.write('/workspace/notes/one.xml', '<one />')

    expect(await subject.read('/workspace/notes/one.xml')).toBe('<one />')
  })

  it('reports a written document as existing', async () => {
    const { driver: subject } = driver()

    await subject.write('/workspace/fresh.xml', '<fresh />')

    // A stale listing made this answer "no" straight after a successful write.
    expect(await subject.exists('/workspace/fresh.xml')).toBe(true)
  })

  it('shows a nested document as a folder in its parent', async () => {
    const { driver: subject } = driver()

    await subject.write('/workspace/notes/one.xml', '<one />')

    expect(await namesIn(subject, '/workspace')).toEqual(['notes'])
    expect(await namesIn(subject, '/workspace/notes')).toEqual(['one.xml'])
  })
})

describe('creating a folder through the API', () => {
  it('creates a folder that is empty', async () => {
    const { driver: subject } = driver()

    await subject.createFolder('/workspace/drafts')

    // It used to resolve without storing anything, so the folder reported
    // success and then was not there.
    expect(await namesIn(subject, '/workspace')).toEqual(['drafts'])
    expect(await subject.exists('/workspace/drafts')).toBe(true)
  })

  it('does not show the marker as a document inside the folder', async () => {
    const { driver: subject } = driver()

    await subject.createFolder('/workspace/drafts')

    expect(await namesIn(subject, '/workspace/drafts')).toEqual([])
  })

  it('accepts a document created inside it afterwards', async () => {
    const { driver: subject } = driver()

    await subject.createFolder('/workspace/drafts')
    await subject.write('/workspace/drafts/a.xml', '<a />')

    expect(await namesIn(subject, '/workspace/drafts')).toEqual(['a.xml'])
  })
})

describe('removing and moving', () => {
  it('removes a document', async () => {
    const { driver: subject } = driver()
    await subject.write('/workspace/fresh.xml', '<fresh />')

    await subject.remove('/workspace/fresh.xml')

    expect(await subject.exists('/workspace/fresh.xml')).toBe(false)
  })

  it('removes a folder with everything below it', async () => {
    const { driver: subject } = driver()
    await subject.write('/workspace/notes/one.xml', '<one />')
    await subject.write('/workspace/notes/two.xml', '<two />')

    await subject.remove('/workspace/notes')

    expect(await namesIn(subject, '/workspace')).toEqual([])
  })

  it('moves a document into another folder, contents intact', async () => {
    const { driver: subject } = driver()
    await subject.createFolder('/workspace/notes')
    await subject.write('/workspace/guide.xml', '<guide />')

    await subject.move('/workspace/guide.xml', '/workspace/notes/guide.xml')

    expect(await subject.read('/workspace/notes/guide.xml')).toBe('<guide />')
    // The old copy used to survive, because removing it went through an
    // optional call the driver never required the backend to provide.
    expect(await subject.exists('/workspace/guide.xml')).toBe(false)
  })

  it('moves a folder with everything below it', async () => {
    const { driver: subject } = driver()
    await subject.write('/workspace/notes/one.xml', '<one />')

    await subject.move('/workspace/notes', '/workspace/archive')

    expect(await subject.read('/workspace/archive/one.xml')).toBe('<one />')
    expect(await subject.exists('/workspace/notes')).toBe(false)
  })
})

describe('what the driver admits it can do', () => {
  it('offers no folder browsing, because a browser has no disk to browse', () => {
    const { driver: subject } = driver()

    expect(subject.capabilities.browse).toBe(false)
  })

  it('offers removal only when the backend can delete', () => {
    const backend = new FakeBackend()
    const withoutDelete: DocumentApi = {
      documents: () => backend.documents(),
      document: (id) => backend.document(id),
      saveDocument: (id, input) => backend.saveDocument(id, input),
    }

    expect(new HttpStorageDriver(withoutDelete).capabilities.remove).toBe(false)
  })
})
