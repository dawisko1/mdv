import { WINDOW_BYTES, windowAround } from '@xmled/editor/abstractions'
import type { DocumentSlice } from '@xmled/workspace/abstractions'
import { fractionOf, pagesOf, sizeOf } from './document-pages'

/** The file the report came from: two gigabytes, not a whole number of windows. */
const HUGE = 2146435157

/**
 * Moves a window the way the workspace does.
 *
 * The real `windowAround` rather than a stand-in: the pager's whole job is to
 * be the inverse of it, and a test against my own idea of how it clamps would
 * agree with the pager and with nothing else.
 */
function move(fraction: number, totalBytes: number): DocumentSlice {
  const at = Math.round(Math.min(1, Math.max(0, fraction)) * totalBytes)
  return { ...windowAround(at, totalBytes), totalBytes }
}

/** Asks for a page, moves there, and reports which page the reader lands on. */
function visit(page: number, totalBytes: number): DocumentSlice {
  const held = move(0, totalBytes)
  return move(fractionOf(page, pagesOf(held), held), totalBytes)
}

describe('paging through a document the editor cannot hold', () => {
  it('divides the document into windows', () => {
    expect(pagesOf(move(0, HUGE)).total).toBe(Math.ceil(HUGE / WINDOW_BYTES))
  })

  it('starts on the first page', () => {
    expect(pagesOf(move(0, HUGE)).current).toBe(0)
  })

  /*
   * The report: Ctrl+End stopped around thirteen thousand lines in, one window
   * from the start. Reaching the last byte is the thing being fixed, so it is
   * asserted directly rather than through a page number.
   */
  it('reaches the final byte of the document', () => {
    expect(visit(pagesOf(move(0, HUGE)).total - 1, HUGE).end).toBe(HUGE)
  })

  it('lands on the page it was asked for', () => {
    const pages = pagesOf(move(0, HUGE))
    for (const page of [1, 2, 17, 500, 2047, pages.total - 2, pages.total - 1]) {
      expect(pagesOf(visit(page, HUGE)).current).toBe(page)
    }
  })

  it('never reports a page past the end', () => {
    const pages = pagesOf(move(1, HUGE))
    expect(pages.current).toBe(pages.total - 1)
  })

  it('treats a document that fits in one window as a single page', () => {
    const small = { start: 0, end: 1000, totalBytes: 1000 }
    expect(pagesOf(small)).toEqual({ current: 0, total: 1 })
    // Nothing to divide by: asking for the only page must not produce a
    // fraction outside the document.
    expect(fractionOf(0, pagesOf(small), small)).toBe(0)
  })

  it('clamps a page outside the document', () => {
    const held = move(0, HUGE)
    const pages = pagesOf(held)
    expect(fractionOf(-5, pages, held)).toBe(0)
    expect(fractionOf(pages.total + 5, pages, held)).toBe(1)
  })
})

describe('saying how big something is', () => {
  it('reads sizes the way a person does', () => {
    expect(sizeOf(512)).toBe('512 B')
    expect(sizeOf(1024)).toBe('1.0 KB')
    expect(sizeOf(512 * 1024)).toBe('512 KB')
    expect(sizeOf(HUGE)).toBe('2.0 GB')
  })
})
