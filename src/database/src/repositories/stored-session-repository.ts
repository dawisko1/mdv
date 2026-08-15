import type { SessionRepository, SessionSnapshot } from '@xmled/workspace'
import type { SessionRow } from '../../entities/session'
import type { Collection, PersistenceDriver } from '../drivers/driver'

/**
 * Return point, stored as one snapshot per workspace.
 */
export class StoredSessionRepository implements SessionRepository {
  private readonly sessions: Collection<SessionRow & Record<string, unknown>>

  /**
   * Creates the repository.
   *
   * @param driver - Engine the snapshots live in.
   */
  public constructor(driver: PersistenceDriver) {
    this.sessions = driver.collection<SessionRow & Record<string, unknown>>('sessions')
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    const row = await this.sessions.findOne({
      orderBy: { field: 'saved_at', direction: 'desc' },
    })
    if (!row) {
      return null
    }
    try {
      return JSON.parse(row.snapshot) as SessionSnapshot
    } catch {
      return null
    }
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.save} */
  public async save(snapshot: SessionSnapshot): Promise<void> {
    await this.sessions.upsert(
      {
        workspace_root: snapshot.root,
        snapshot: JSON.stringify(snapshot),
        saved_at: snapshot.savedAt,
      },
      ['workspace_root'],
    )
  }
}
