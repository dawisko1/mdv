import type { Migration } from '../src'
import { CreateUsersTable } from './2026_01_01_000001_create_users_table'
import { CreatePreferencesTable } from './2026_01_01_000002_create_preferences_table'
import { CreateSessionsTable } from './2026_01_01_000003_create_sessions_table'
import { CreateDocumentsTable } from './2026_01_01_000004_create_documents_table'

/**
 * Every migration of the product, in file name order.
 *
 * The runner sorts by name, so adding a file here is enough; the array only
 * exists because bundlers cannot glob a directory at runtime.
 */
export const migrations: readonly Migration[] = [
  new CreateUsersTable(),
  new CreatePreferencesTable(),
  new CreateSessionsTable(),
  new CreateDocumentsTable(),
]
