import {
  inlineTargetOf,
  slugify,
  wikiTargetOf,
  type DocumentId,
  type MarkdownLink,
  type MarkdownTree,
} from '@mdv/editor'
import type { ReferenceReader } from '../contracts'
import type { DocumentReference, ReferenceStyle } from '../model'

/**
 * Reads the link structure of a document.
 *
 * Two ways of writing a link reach the graph: `[[notes/guide#Intro]]`, which
 * names a document by its workspace-relative path, and `[label](../guide.md#intro)`,
 * which names it relative to the document it is written in. Both resolve to the
 * same identifier, and their anchors to the same heading slug, so the graph
 * does not care which one the author preferred. Links to anything that is not
 * a Markdown file of the workspace — a website, an image — are not edges.
 */
export class ReferenceExtractor implements ReferenceReader {
  /** {@inheritDoc ReferenceReader.references} */
  public references(documentId: DocumentId, tree: MarkdownTree): readonly DocumentReference[] {
    return tree.links.flatMap((link) => this.readReference(documentId, link))
  }

  /** {@inheritDoc ReferenceReader.anchors} */
  public anchors(tree: MarkdownTree): readonly string[] {
    return tree.headings.map((heading) => heading.slug)
  }

  /** Turns one link into a reference, dropping links that point at no document. */
  private readReference(documentId: DocumentId, link: MarkdownLink): DocumentReference[] {
    const style = styleOf(link)
    if (!style) {
      return []
    }
    const to =
      style === 'wiki' ? wikiTargetOf(link.target) : inlineTargetOf(documentId, link.target)
    if (!to) {
      return []
    }
    const anchor = link.anchor === undefined ? '' : slugify(link.anchor)
    return [
      {
        from: documentId,
        to,
        range: link.range,
        targetRange: link.targetRange,
        raw: link.target,
        style,
        ...(anchor.length > 0 ? { anchor } : {}),
      },
    ]
  }
}

/** The reference style of a link, or null for a link that is never a reference. */
function styleOf(link: MarkdownLink): ReferenceStyle | null {
  switch (link.style) {
    case 'wiki':
    case 'inline':
    case 'definition':
      return link.style
    default:
      return null
  }
}
