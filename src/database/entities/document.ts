/**
 * Row of the `documents` table: one Markdown document owned by one account.
 */
export interface DocumentRow {
  /** Primary key. */
  readonly id: number
  /** Account the document belongs to. */
  readonly user_id: number
  /** Identifier the client addresses the document by, unique per account. */
  readonly document_id: string
  /** Path inside the workspace, relative to its root. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** Markdown source. */
  readonly content: string
  /** Moment the row was written, milliseconds since the epoch. */
  readonly created_at: number
  /** Moment the row was last changed, milliseconds since the epoch. */
  readonly updated_at: number
}
