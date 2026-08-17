import type { DocumentId } from '@xmled/editor'
import type { LinkRepository } from '../contracts'
import type { DocumentLinks } from '../model'

/**
 * Link index held in memory.
 *
 * The graph is derived data: it is rebuilt from the documents on start-up, so
 * it needs no durable storage. Swapping in a persistent repository later only
 * means binding another implementation.
 */
export class InMemoryLinkRepository implements LinkRepository {
  private readonly entries = new Map<DocumentId, DocumentLinks>()

  /** {@inheritDoc LinkRepository.put} */
  public put(links: DocumentLinks): void {
    this.entries.set(links.descriptor.id, links)
  }

  /** {@inheritDoc LinkRepository.get} */
  public get(id: DocumentId): DocumentLinks | null {
    return this.entries.get(id) ?? null
  }

  /** {@inheritDoc LinkRepository.all} */
  public all(): readonly DocumentLinks[] {
    return [...this.entries.values()]
  }

  /** {@inheritDoc LinkRepository.remove} */
  public remove(id: DocumentId): void {
    this.entries.delete(id)
  }

  /** {@inheritDoc LinkRepository.clear} */
  public clear(): void {
    this.entries.clear()
  }
}
