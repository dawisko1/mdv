import type { DocumentRepository } from '../contracts'
import { DocumentNotFoundError, InvalidDocumentError, type Document } from '../model'
import { DocumentService } from './document-service'

/** A repository holding documents per account, with no rules of its own. */
class MemoryDocuments implements DocumentRepository {
  private readonly rows = new Map<string, Document>()

  public async listFor(accountId: number): Promise<readonly Document[]> {
    return [...this.rows.entries()]
      .filter(([key]) => key.startsWith(`${accountId}:`))
      .map(([, document]) => document)
      .sort((left, right) => left.path.localeCompare(right.path))
  }

  public async findFor(accountId: number, id: string): Promise<Document | null> {
    return this.rows.get(`${accountId}:${id}`) ?? null
  }

  public async save(
    accountId: number,
    id: string,
    draft: { path: string; title: string; content: string },
  ): Promise<Document> {
    const stored = { id, ...draft }
    this.rows.set(`${accountId}:${id}`, stored)
    return stored
  }

  public async removeFor(accountId: number, id: string): Promise<boolean> {
    return this.rows.delete(`${accountId}:${id}`)
  }
}

function service(): { service: DocumentService; documents: MemoryDocuments } {
  const documents = new MemoryDocuments()
  return { service: new DocumentService(documents), documents }
}

const DRAFT = { path: 'guide.xml', title: 'Guide', content: '<guide />' }

describe('storing a document', () => {
  it('stores it and reads it back', async () => {
    const { service: subject } = service()

    await subject.save(1, 'guide', DRAFT)

    expect(await subject.read(1, 'guide')).toMatchObject({
      path: 'guide.xml',
      content: '<guide />',
    })
  })

  it('replaces the document already stored under that identifier', async () => {
    const { service: subject } = service()

    await subject.save(1, 'guide', DRAFT)
    await subject.save(1, 'guide', { ...DRAFT, content: '<guide edited="yes" />' })

    expect((await subject.list(1)).length).toBe(1)
    expect((await subject.read(1, 'guide')).content).toContain('edited')
  })

  it('falls back to a path derived from the identifier', async () => {
    const { service: subject } = service()

    const stored = await subject.save(1, 'guide', { ...DRAFT, path: '  ' })

    expect(stored.path).toBe('guide.xml')
  })

  it('stores a path relative to the root, whatever separator it arrived with', async () => {
    const { service: subject } = service()

    const stored = await subject.save(1, 'one', { ...DRAFT, path: '\\notes\\one.xml' })

    expect(stored.path).toBe('notes/one.xml')
  })

  it('names an untitled document after its identifier', async () => {
    const { service: subject } = service()

    const stored = await subject.save(1, 'guide', { ...DRAFT, title: '   ' })

    expect(stored.title).toBe('guide')
  })

  it('refuses an identifier carrying a path separator', async () => {
    const { service: subject } = service()

    await expect(subject.save(1, 'notes/one', DRAFT)).rejects.toBeInstanceOf(InvalidDocumentError)
  })

  it('refuses an empty identifier', async () => {
    const { service: subject } = service()

    await expect(subject.save(1, '  ', DRAFT)).rejects.toBeInstanceOf(InvalidDocumentError)
  })

  it('refuses a path that climbs out of the workspace', async () => {
    const { service: subject } = service()

    // Stored paths are joined onto a root by whoever reads them back, so a
    // traversal segment would resolve outside the workspace entirely.
    await expect(
      subject.save(1, 'escape', { ...DRAFT, path: '../../etc/passwd' }),
    ).rejects.toBeInstanceOf(InvalidDocumentError)
  })
})

describe('reading and removing', () => {
  it('reports a document the account does not have', async () => {
    const { service: subject } = service()

    await expect(subject.read(1, 'absent')).rejects.toBeInstanceOf(DocumentNotFoundError)
  })

  it('removes a document', async () => {
    const { service: subject } = service()
    await subject.save(1, 'guide', DRAFT)

    await subject.remove(1, 'guide')

    expect(await subject.list(1)).toEqual([])
  })

  it('reports a removal of something that was not there', async () => {
    const { service: subject } = service()

    await expect(subject.remove(1, 'absent')).rejects.toBeInstanceOf(DocumentNotFoundError)
  })
})

describe('one account and another', () => {
  it('does not list another account’s documents', async () => {
    const { service: subject } = service()

    await subject.save(1, 'guide', DRAFT)

    expect(await subject.list(2)).toEqual([])
  })

  it('does not read another account’s document, even with the right identifier', async () => {
    const { service: subject } = service()
    await subject.save(1, 'guide', DRAFT)

    // The identifier is chosen by the client, so scoping every lookup by the
    // owner is the only thing keeping one workspace out of another.
    await expect(subject.read(2, 'guide')).rejects.toBeInstanceOf(DocumentNotFoundError)
  })

  it('does not remove another account’s document', async () => {
    const { service: subject } = service()
    await subject.save(1, 'guide', DRAFT)

    await expect(subject.remove(2, 'guide')).rejects.toBeInstanceOf(DocumentNotFoundError)
    expect(await subject.list(1)).toHaveLength(1)
  })

  it('lets two accounts hold the same identifier independently', async () => {
    const { service: subject } = service()

    await subject.save(1, 'guide', { ...DRAFT, content: '<mine />' })
    await subject.save(2, 'guide', { ...DRAFT, content: '<theirs />' })

    expect((await subject.read(1, 'guide')).content).toBe('<mine />')
    expect((await subject.read(2, 'guide')).content).toBe('<theirs />')
  })
})
