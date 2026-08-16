/**
 * What the index currently holds.
 */
export interface IndexStatus {
  /** Resources with entries in the index. */
  readonly resources: number
  /** Distinct terms held across every kind. */
  readonly terms: number
  /** True while a scan is running. */
  readonly scanning: boolean
  /** Resources read by the last completed scan, or `null` before the first. */
  readonly lastScan: number | null
  /** Resources the last scan could not read. */
  readonly failed: number
}

/**
 * Empty status, published before anything has been indexed.
 */
export const emptyIndexStatus: IndexStatus = {
  resources: 0,
  terms: 0,
  scanning: false,
  lastScan: null,
  failed: 0,
}
