/**
 * Database package.
 *
 * Owns the connection abstraction, a little Laravel-style schema builder, the
 * migration runner, and the SQL repositories the desktop and the server bind
 * behind domain contracts.
 *
 * @packageDocumentation
 */
export * from './contracts'
export * from './schema/blueprint'
export * from './schema/schema-builder'
export * from './migrations/migrator'
export * from './drivers/sqlite-connection'
export * from './drivers/postgres-connection'
export * from './repositories/sqlite-preferences-repository'
export * from './repositories/sqlite-session-repository'
export * from './repositories/sql-account-repository'
export { migrations } from '../migrations'
