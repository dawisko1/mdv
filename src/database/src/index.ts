/**
 * Database package.
 *
 * Owns the persistence driver abstraction, the drivers that implement it, a
 * small Laravel-style schema builder, the migration runner and the
 * repositories the desktop and the server bind behind domain contracts.
 *
 * The layering is `model → application → repository → records → driver → engine`
 * (ADR 017): nothing above a driver names an engine or writes a statement.
 *
 * @packageDocumentation
 */
export * from './contracts'
export * from './drivers/driver'
export * from './drivers/factories'
export * from './drivers/sql-driver'
export * from './drivers/memory-driver'
export * from './drivers/sqlite-connection'
export * from './drivers/postgres-connection'
export * from './schema/blueprint'
export * from './schema/schema-builder'
export * from './migrations/migrator'
export * from './repositories/account-repository'
export * from './repositories/document-repository'
export * from './repositories/stored-preferences-repository'
export * from './repositories/stored-session-repository'
export { migrations } from '../migrations'
