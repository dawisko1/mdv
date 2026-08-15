/**
 * Row of the `sessions` table: the return point of one workspace.
 */
export interface SessionRow {
  /** Primary key. */
  readonly id: number
  /** Absolute path of the workspace the snapshot belongs to. */
  readonly workspace_root: string
  /** JSON encoded {@link @xmled/workspace#SessionSnapshot}. */
  readonly snapshot: string
  /** Moment the snapshot was taken, milliseconds since the epoch. */
  readonly saved_at: number
}
