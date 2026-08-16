/**
 * Storage domain.
 *
 * Owns what the user does to the shape of their workspace: opening a folder,
 * creating, renaming, moving and deleting the nodes inside it. It speaks in
 * intents and never in system calls — a driver, mounted by the host, turns
 * each intent into whatever its platform actually supports (ADR 024).
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: `abstractions` already exports this name as a
// type, and two star exports of one name are ambiguous — ES modules resolve
// that by exporting neither, which turns the class into `undefined` at run
// time. An explicit export wins over a star.
export { StorageFacade } from './facade/storage-facade'
export * from './provider'

export { NodeService } from './services/node-service'
export { StorageService } from './services/storage-service'
