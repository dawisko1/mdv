import type { DocumentSlice } from '@xmled/workspace/abstractions'

/**
 * A document divided into windows the editor can hold one at a time.
 */
export interface DocumentPages {
  /** Zero-based window the reader is on. */
  readonly current: number
  /** How many windows the document divides into. */
  readonly total: number
}

/**
 * Divides a document into pages the size of the window that is held.
 *
 * The workspace moves a window by fraction, which is the right lever for it to
 * offer: it says nothing about how big a window is or how many there are, so
 * the strategy can change without the callers changing. A pager needs whole
 * numbered steps, and this is the one place that converts between the two.
 *
 * @param held - Window currently loaded.
 * @returns Which page is showing and how many there are.
 */
export function pagesOf(held: DocumentSlice): DocumentPages {
  const size = pageSize(held)
  const total = Math.max(1, Math.ceil(held.totalBytes / size))
  return { current: pageAt(held, size, total), total }
}

/**
 * Works out the fraction that brings a page into view.
 *
 * The ends are named rather than calculated. A document is almost never a whole
 * number of windows long, so aiming the last page at where it "should" start
 * leaves a remainder unreachable — which is the defect this pager exists to fix,
 * reintroduced by arithmetic.
 *
 * @param page - Zero-based page to move to.
 * @param pages - Division the page belongs to.
 * @param held - Window currently loaded, read for its size.
 * @returns The fraction to hand to the workspace, from zero to one.
 */
export function fractionOf(page: number, pages: DocumentPages, held: DocumentSlice): number {
  if (page <= 0) {
    return 0
  }
  if (page >= pages.total - 1) {
    return 1
  }
  const size = pageSize(held)
  // The middle of the wanted page: the workspace centres the window on the
  // position it is given, so aiming at the centre is what makes the window
  // land on the page boundary.
  return Math.min(1, (page * size + size / 2) / held.totalBytes)
}

/** How many bytes one page holds, never zero. */
function pageSize(held: DocumentSlice): number {
  return Math.max(1, held.end - held.start)
}

/**
 * Names the page a window is showing.
 *
 * The ends are recognised by touching the ends rather than by dividing, for the
 * same reason {@link fractionOf} names them: the last window overlaps the one
 * before it, so its start divided by the page size is not the last page.
 */
function pageAt(held: DocumentSlice, size: number, total: number): number {
  if (held.start <= 0) {
    return 0
  }
  if (held.end >= held.totalBytes) {
    return total - 1
  }
  return Math.min(total - 1, Math.max(0, Math.round(held.start / size)))
}

/**
 * Says how big something is in the units a person reads.
 *
 * @param bytes - Size to describe.
 * @returns The size with its unit, such as `2.0 GB`.
 */
export function sizeOf(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`
}
