import type { SessionRepository, SessionSnapshot } from '@xmled/workspace/abstractions'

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

  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    return this.stored
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.save} */
  public async save(snapshot: SessionSnapshot): Promise<void> {
    this.stored = snapshot
  }
}
