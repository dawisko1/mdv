/**
 * Storage drivers.
 *
 * The platform half of the storage domain: each driver turns the domain's
 * intents into whatever its system can actually do. They live here rather than
 * in the apps that use them because a driver inside an app is a driver nobody
 * else can reuse, and because two hosts running on the same platform should
 * not each write their own (ADR 024).
 *
 * Everything exported here is browser safe. `@xmled/storage-drivers/node`
 * holds the ones that need Node.
 *
 * @packageDocumentation
 */
export { MemoryStorageDriver } from './memory-storage-driver'
export { BridgeStorageDriver, type StorageBridge } from './bridge-storage-driver'
export { HttpStorageDriver, type HttpStorageDriverOptions } from './http-storage-driver'
export { TraceFileSink, type TraceFileSinkOptions } from './trace-file-sink'
