/**
 * Removes duplicate entries while preserving the original order.
 *
 * @param items - Items to deduplicate.
 * @returns A new array without duplicates.
 */
export function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)]
}

/**
 * Groups items by a derived key.
 *
 * @param items - Items to group.
 * @param keyOf - Derives the grouping key of an item.
 * @returns A map from key to the items carrying it.
 */
export function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const bucket = groups.get(key)
    if (bucket) {
      bucket.push(item)
    } else {
      groups.set(key, [item])
    }
  }
  return groups
}

/**
 * Increments the counter stored for a key.
 *
 * @param counters - Map of counters, mutated in place.
 * @param key - Key whose counter is incremented.
 */
export function increment<K>(counters: Map<K, number>, key: K): void {
  counters.set(key, (counters.get(key) ?? 0) + 1)
}

/**
 * Sorts entries by descending frequency, then alphabetically.
 *
 * @param counters - Map from label to occurrence count.
 * @returns The labels ordered by relevance.
 */
export function byFrequency(counters: ReadonlyMap<string, number>): string[] {
  return [...counters.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([label]) => label)
}
