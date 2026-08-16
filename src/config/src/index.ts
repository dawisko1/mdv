/**
 * Configuration layer.
 *
 * Mirrors the Laravel arrangement: `env` is the only place that reads the
 * process environment, the `*.ts` config modules turn it into typed settings,
 * and `container.ts` is the single source of truth mapping every abstraction
 * to the implementation that fulfils it.
 *
 * @packageDocumentation
 */
export * from './env'
export * from './define-config'
export * from './app'
export * from './api'
export * from './observability'
export * from './editor'
export * from './indexer'
export * from './workbench'
export * from './database'
export * from './persistence'
export * from './auth'
export * from './cors'
export * from './container'
export * from './adapters/editor-document-gateway'
export * from './adapters/vocabulary-index'
export * from './providers/workspace-index-provider'
