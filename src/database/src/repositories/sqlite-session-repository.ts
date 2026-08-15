import type { SessionRepository, SessionSnapshot } from '@xmled/workspace'
import type { SessionRow } from '../../entities'
import type { DatabaseConnection } from '../contracts'

/**
 * Return point stored as one JSON snapshot per workspace.
 */
export class SqliteSessionRepository implements SessionRepository {
  /**
   * Creates the repository.
   *
   * @param connection - Database the snapshots live in.
   */
  public constructor(private readonly connection: DatabaseConnection) {}

  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    const rows = await this.connection.query<SessionRow>(
      'SELECT id, workspace_root, snapshot, saved_at FROM sessions ORDER BY saved_at DESC LIMIT 1',
    )
    const row = rows[0]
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
    await this.connection.execute(
      `INSERT INTO sessions (workspace_root, snapshot, saved_at) VALUES (?, ?, ?)
       ON CONFLICT(workspace_root) DO UPDATE SET snapshot = excluded.snapshot, saved_at = excluded.saved_at`,
      [snapshot.root, JSON.stringify(snapshot), snapshot.savedAt],
    )
  }
}
