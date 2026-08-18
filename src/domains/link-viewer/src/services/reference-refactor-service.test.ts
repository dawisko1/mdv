import { MemoryFileSystem } from '@xmled/fakes'
import { fixedRoot } from '@xmled/common'
import { InMemoryLinkRepository } from '../repositories/in-memory-link-repository'
import { ReferenceRefactorService } from './reference-refactor-service'

const GUIDE = '<guide>\n  <chapter id="intro">Read on.</chapter>\n</guide>\n'
const INDEX =
  '<index>\n  <reference to="guide" />\n  <reference to="guide#intro" />\n  <reference to="other" />\n</index>\n'

/** Puts a small workspace in memory with the index already built. */
function refactoring(files: Record<string, string>): {
  readonly service: ReferenceRefactorService
  readonly disk: MemoryFileSystem
} {
  const disk = new MemoryFileSystem({ ...files })
  const links = new InMemoryLinkRepository()
  links.put({
    descriptor: { id: 'index', path: '/w/index.xml', title: 'index' },
    references: [
      { from: 'index', to: 'guide', range: { start: 0, end: 0 }, raw: 'guide' },
      {
        from: 'index',
        to: 'guide',
        range: { start: 0, end: 0 },
        raw: 'guide#intro',
        anchor: 'intro',
      },
      { from: 'index', to: 'other', range: { start: 0, end: 0 }, raw: 'other' },
    ],
    anchors: [],
  })
  return {
    service: new ReferenceRefactorService(disk, fixedRoot('/w'), links),
    disk,
  }
}

describe('moving a document that other documents point at', () => {
  /*
   * The report: moving a file breaks links. A reference names a document by an
   * identifier derived from its path, so a rename silently invalidates every
   * link into it — nothing errors, and the next time anyone looks the graph has
   * a hole where the document was.
   */
  it('repoints the references at the new identifier', async () => {
    const { service, disk } = refactoring({ '/w/index.xml': INDEX, '/w/guide.xml': GUIDE })

    await service.rename('/w/guide.xml', '/w/manual.xml')

    const rewritten = await disk.read('/w/index.xml')
    expect(rewritten).toContain('<reference to="manual" />')
    expect(rewritten).not.toContain('to="guide"')
  })

  it('keeps the anchor, which moved with the document', async () => {
    const { service, disk } = refactoring({ '/w/index.xml': INDEX, '/w/guide.xml': GUIDE })

    await service.rename('/w/guide.xml', '/w/manual.xml')

    expect(await disk.read('/w/index.xml')).toContain('<reference to="manual#intro" />')
  })

  it('leaves references to other documents alone', async () => {
    const { service, disk } = refactoring({ '/w/index.xml': INDEX, '/w/guide.xml': GUIDE })

    await service.rename('/w/guide.xml', '/w/manual.xml')

    expect(await disk.read('/w/index.xml')).toContain('<reference to="other" />')
  })

  it('changes nothing else in the document', async () => {
    const { service, disk } = refactoring({ '/w/index.xml': INDEX, '/w/guide.xml': GUIDE })

    await service.rename('/w/guide.xml', '/w/manual.xml')

    // Reformatting a file as a side effect of renaming another one is not a
    // refactor anybody asked for.
    expect(await disk.read('/w/index.xml')).toBe(
      INDEX.replace('to="guide"', 'to="manual"').replace('to="guide#intro"', 'to="manual#intro"'),
    )
  })

  it('reports what it rewrote', async () => {
    const { service } = refactoring({ '/w/index.xml': INDEX, '/w/guide.xml': GUIDE })

    const outcome = await service.rename('/w/guide.xml', '/w/manual.xml')

    // The user is told because the refactor edited files they did not have
    // open, and a silent write is indistinguishable from a bug in their diff.
    expect(outcome).toEqual({ documents: 1, references: 2, paths: ['/w/index.xml'] })
  })

  it('does nothing when the identifier did not change', async () => {
    const { service, disk } = refactoring({ '/w/index.xml': INDEX, '/w/guide.xml': GUIDE })

    const outcome = await service.rename('/w/guide.xml', '/w/guide.xml')

    expect(outcome).toEqual({ documents: 0, references: 0, paths: [] })
    expect(await disk.read('/w/index.xml')).toBe(INDEX)
  })

  it('skips a referring document that is no longer there', async () => {
    const { service } = refactoring({ '/w/guide.xml': GUIDE })

    // Deleting a document in the same breath as a move is not an error; it is
    // just nothing to rewrite.
    await expect(service.rename('/w/guide.xml', '/w/manual.xml')).resolves.toEqual({
      documents: 0,
      references: 0,
      paths: [],
    })
  })

  it('handles a reference written with single quotes', async () => {
    const single = "<index>\n  <reference to='guide' />\n</index>\n"
    const { service, disk } = refactoring({ '/w/index.xml': single, '/w/guide.xml': GUIDE })

    await service.rename('/w/guide.xml', '/w/manual.xml')

    expect(await disk.read('/w/index.xml')).toContain("to='manual'")
  })
})
