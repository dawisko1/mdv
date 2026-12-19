import type { SessionRepository, SessionSnapshot } from '@mdv/workspace/abstractions'

/**
 * Return point repository backed by a field.
 */
export class MemorySessionRepository implements SessionRepository {
  /** Snapshot currently stored. */
  public stored: SessionSnapshot | null

  /**
   * Creates the repository.
   *
   * @param initial - Snapshot the repository starts with.
   */
  public constructor(initial: SessionSnapshot | null = null) {
    this.stored = initial
  }

  /** {@inheritDoc @mdv/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    return this.stored
  }

  /** {@inheritDoc @mdv/workspace#SessionRepository.save} */
  public async save(snapshot: SessionSnapshot): Promise<void> {
    this.stored = snapshot
  }
}
