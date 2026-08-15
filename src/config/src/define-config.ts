/**
 * Readers for each field of a configuration object.
 *
 * @typeParam T - Shape of the configuration.
 */
export type ConfigReaders<T> = { readonly [K in keyof T]: () => T[K] }

/**
 * Builds a configuration object whose fields are read on access.
 *
 * Eagerly computed configuration is a trap in a Node process: the module is
 * evaluated the moment something imports it, which may be before the entry
 * point had a chance to load `.env`. The value would then be the fallback
 * forever, and whether it was correct would depend on import order — a bug
 * that reappears whenever an import is reordered.
 *
 * Reading on access removes the question entirely, and lets a test change the
 * environment between cases.
 *
 * @param readers - One reader per field.
 * @returns A frozen object whose properties evaluate their reader on access.
 */
export function defineConfig<T extends object>(readers: ConfigReaders<T>): T {
  const config = {} as T
  for (const key of Object.keys(readers) as (keyof T)[]) {
    Object.defineProperty(config, key, {
      get: () => readers[key](),
      enumerable: true,
    })
  }
  return Object.freeze(config)
}
