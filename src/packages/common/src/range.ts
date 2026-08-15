/**
 * Half-open span of a text document expressed in UTF-16 offsets.
 */
export interface TextRange {
  /** Inclusive start offset. */
  readonly start: number
  /** Exclusive end offset. */
  readonly end: number
}

/**
 * Zero-based line and column pair.
 */
export interface TextPosition {
  /** Zero-based line index. */
  readonly line: number
  /** Zero-based column index within the line. */
  readonly column: number
}

/**
 * Builds a text range.
 *
 * @param start - Inclusive start offset.
 * @param end - Exclusive end offset.
 * @returns The range describing the span.
 */
export function range(start: number, end: number): TextRange {
  return { start, end }
}

/**
 * Tests whether an offset falls inside a range, end offset included.
 *
 * @param span - Range to test against.
 * @param offset - Offset to test.
 * @returns True when the offset is inside the span.
 */
export function containsOffset(span: TextRange, offset: number): boolean {
  return offset >= span.start && offset <= span.end
}

/**
 * Tests whether two ranges overlap.
 *
 * @param left - First range.
 * @param right - Second range.
 * @returns True when the ranges share at least one offset.
 */
export function overlaps(left: TextRange, right: TextRange): boolean {
  return left.start < right.end && right.start < left.end
}

/**
 * Converts an offset into a line/column position.
 *
 * @param source - Document the offset points into.
 * @param offset - Offset to convert.
 * @returns The equivalent line and column.
 */
export function positionAt(source: string, offset: number): TextPosition {
  const clamped = Math.max(0, Math.min(offset, source.length))
  let line = 0
  let lineStart = 0
  for (let index = 0; index < clamped; index += 1) {
    if (source[index] === '\n') {
      line += 1
      lineStart = index + 1
    }
  }
  return { line, column: clamped - lineStart }
}

/**
 * Converts a line/column position into an offset.
 *
 * @param source - Document the position points into.
 * @param position - Position to convert.
 * @returns The equivalent offset, clamped to the document length.
 */
export function offsetAt(source: string, position: TextPosition): number {
  const lines = source.split('\n')
  const lineIndex = Math.max(0, Math.min(position.line, lines.length - 1))
  let offset = 0
  for (let index = 0; index < lineIndex; index += 1) {
    offset += (lines[index] ?? '').length + 1
  }
  return Math.min(offset + position.column, source.length)
}
