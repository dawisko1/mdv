/**
 * One body of documents the viewer can show.
 */
export interface Collection {
  /** Slug used in the URL fragment. */
  readonly id: string
  /** Name shown in the navigation. */
  readonly title: string
  /** One line describing what is inside. */
  readonly blurb: string
  /** Documents, in the order they should be listed. */
  readonly documents: readonly Document[]
}

/**
 * One markdown document.
 */
export interface Document {
  /** Slug used in the URL fragment. */
  readonly id: string
  /** Name shown in the list. */
  readonly title: string
  /** Raw markdown source. */
  readonly source: string
}

/*
 * Read at build time rather than fetched: the architecture lives outside this
 * app's folder, so a built page has no server able to serve it. Inlining the
 * text keeps the output self-contained and the viewer honest about what it is
 * showing — whatever was in the repository when it was built.
 */
const adrs = import.meta.glob('../../../../architecture/ADRs/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const diagrams = import.meta.glob('../../../../architecture/diagrams/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const devnotes = import.meta.glob('../../../../architecture/devnotes/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/**
 * Every collection the viewer offers.
 *
 * The ADRs, the diagrams and the development notes used to be three links to
 * the GitHub home page, which answered none of the questions a reader arrived
 * with.
 */
export const collections: readonly Collection[] = [
  {
    id: 'adrs',
    title: 'Architecture decisions',
    blurb: 'Numbered, one decision per file, newest last.',
    documents: documentsOf(adrs),
  },
  {
    id: 'diagrams',
    title: 'C4 diagrams',
    blurb: 'Context, containers, components, composition.',
    documents: documentsOf(diagrams),
  },
  {
    id: 'devnotes',
    title: 'Development notes',
    blurb: 'How to work in the codebase without rediscovering it.',
    documents: documentsOf(devnotes),
  },
]

/**
 * Finds one collection by its slug.
 *
 * @param id - Slug from the URL fragment.
 * @returns The collection, or `undefined` when the slug names none.
 */
export function collectionOf(id: string): Collection | undefined {
  return collections.find((collection) => collection.id === id)
}

/**
 * Turns the globbed modules into documents, sorted by file name.
 *
 * @param modules - Raw sources keyed by path.
 * @returns The documents of one collection.
 */
function documentsOf(modules: Record<string, unknown>): readonly Document[] {
  return Object.entries(modules)
    .map(([path, source]) => {
      const name = path.split('/').pop() ?? path
      return {
        id: name.replace(/\.md$/i, ''),
        title: titleOf(String(source), name),
        source: String(source),
      }
    })
    .sort((left, right) => left.id.localeCompare(right.id))
}

/**
 * Reads a document's title from its first heading.
 *
 * Falls back to the file name, so a document without one is still listed
 * rather than appearing blank.
 *
 * @param source - Markdown source.
 * @param fileName - Name of the file it came from.
 * @returns The title to show.
 */
function titleOf(source: string, fileName: string): string {
  const heading = /^#\s+(.+)$/m.exec(source)?.[1]
  return heading?.trim() || fileName.replace(/\.md$/i, '')
}
