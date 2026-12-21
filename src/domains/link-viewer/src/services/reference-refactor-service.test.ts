import { MemoryFileSystem } from '@mdv/fakes'
import { fixedRoot } from '@mdv/common'
import { MarkdownParser } from '@mdv/editor'
import { InMemoryLinkRepository } from '../repositories/in-memory-link-repository'
import { ReferenceExtractor } from './reference-extractor'
import { ReferenceRefactorService } from './reference-refactor-service'

const GUIDE = '# Guide\n\n## Intro\n\nRead on.\n'
const INDEX = [
  '# Index',
  '',
  '- [[guide]]',
  '- [[guide#Intro|the introduction]]',
  '- [the guide](guide.md)',
  '- [[other]]',
  '',
  'The guide is mentioned here in prose, and stays as it is.',
  '',
].join('\n')

/** Puts a small workspace in memory with the index already built. */
function refactoring(files: Record<string, string>): {
  readonly service: ReferenceRefactorService
  readonly disk: MemoryFileSystem
} {
  const disk = new MemoryFileSystem({ ...files })
  const links = new InMemoryLinkRepository()
  const parser = new MarkdownParser()
  const reader = new ReferenceExtractor()
  links.put({
    descriptor: { id: 'index', path: '/w/index.md', title: 'index' },
    references: reader.references('index', parser.parse(INDEX)),
    anchors: [],
  })
  return {
    service: new ReferenceRefactorService(disk, fixedRoot('/w'), links, parser, reader),
    disk,
  }
}

describe('moving a document that other documents point at', () => {
  /*
   * A link names a document by its path, so a rename silently invalidates every
   * link into it — nothing errors, and the next time anyone looks the graph has
   * a hole where the document was.
   */
  it('repoints wiki links at the new identifier, anchor and label kept', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX, '/w/guide.md': GUIDE })

    await service.rename('/w/guide.md', '/w/manual.md')

    const rewritten = await disk.read('/w/index.md')
    expect(rewritten).toContain('- [[manual]]')
    expect(rewritten).toContain('- [[manual#Intro|the introduction]]')
  })

  it('repoints inline links with a path relative to the referring document', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX, '/w/guide.md': GUIDE })

    await service.rename('/w/guide.md', '/w/books/manual.md')

    expect(await disk.read('/w/index.md')).toContain('- [the guide](books/manual.md)')
  })

  it('leaves links to other documents and prose alone', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX, '/w/guide.md': GUIDE })

    await service.rename('/w/guide.md', '/w/manual.md')

    const rewritten = await disk.read('/w/index.md')
    expect(rewritten).toContain('- [[other]]')
    expect(rewritten).toContain('The guide is mentioned here in prose, and stays as it is.')
  })

  it('changes nothing else in the document', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX, '/w/guide.md': GUIDE })

    await service.rename('/w/guide.md', '/w/manual.md')

    expect(await disk.read('/w/index.md')).toBe(
      INDEX.replace('[[guide]]', '[[manual]]')
        .replace('[[guide#', '[[manual#')
        .replace('(guide.md)', '(manual.md)'),
    )
  })

  it('reports what it rewrote', async () => {
    const { service } = refactoring({ '/w/index.md': INDEX, '/w/guide.md': GUIDE })

    const outcome = await service.rename('/w/guide.md', '/w/manual.md')

    // The user is told because the refactor edited files they did not have
    // open, and a silent write is indistinguishable from a bug in their diff.
    expect(outcome).toEqual({ documents: 1, references: 3, paths: ['/w/index.md'] })
  })

  it('does nothing when the identifier did not change', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX, '/w/guide.md': GUIDE })

    const outcome = await service.rename('/w/guide.md', '/w/guide.md')

    expect(outcome).toEqual({ documents: 0, references: 0, paths: [] })
    expect(await disk.read('/w/index.md')).toBe(INDEX)
  })

  it('skips a referring document that is no longer there', async () => {
    const { service } = refactoring({ '/w/guide.md': GUIDE })

    await expect(service.rename('/w/guide.md', '/w/manual.md')).resolves.toEqual({
      documents: 0,
      references: 0,
      paths: [],
    })
  })
})

describe('moving a document, beyond the links into it', () => {
  it("rewrites the moved document's own relative links from its new folder", async () => {
    const own = '# Guide\n\nSee [the index](index.md) and [[index]].\n'
    const { service, disk } = refactoring({ '/w/index.md': INDEX, '/w/books/manual.md': own })

    await service.rename('/w/guide.md', '/w/books/manual.md')

    const moved = await disk.read('/w/books/manual.md')
    expect(moved).toContain('[the index](../index.md)')
    // A wiki link names a workspace path, which did not move.
    expect(moved).toContain('[[index]]')
  })

  it('keeps the extension the moved document has', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX })

    await service.rename('/w/guide.md', '/w/manual.markdown')

    expect(await disk.read('/w/index.md')).toContain('- [the guide](manual.markdown)')
  })

  it('encodes what a link destination cannot carry', async () => {
    const { service, disk } = refactoring({ '/w/index.md': INDEX })

    await service.rename('/w/guide.md', '/w/Q&A (draft).md')

    expect(await disk.read('/w/index.md')).toContain('- [the guide](Q%26A%20%28draft%29.md)')
  })
})
