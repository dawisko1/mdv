/**
 * Row of the `preferences` table: one row per setting, per scope.
 */
export interface PreferenceRow {
  /** Primary key. */
  readonly id: number
  /** Owner of the setting, `local` on the desktop. */
  readonly scope: string
  /** Name of the setting. */
  readonly key: string
  /** JSON encoded value. */
  readonly value: string
  /** Last update timestamp, milliseconds since the epoch. */
  readonly updated_at: number | null
}
