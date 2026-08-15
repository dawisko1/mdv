/**
 * Row of the `users` table.
 */
export interface UserRow {
  /** Primary key. */
  readonly id: number
  /** Login address, unique. */
  readonly email: string
  /** Display name. */
  readonly name: string
  /** Argon2 hash of the password. */
  readonly password_hash: string
  /** Role governing what the account may do. */
  readonly role: string
  /** Creation timestamp, milliseconds since the epoch. */
  readonly created_at: number | null
  /** Last update timestamp, milliseconds since the epoch. */
  readonly updated_at: number | null
}
