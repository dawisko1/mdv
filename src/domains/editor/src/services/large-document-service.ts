import type { RangedStorage } from '../contracts'
import {
  chooseStrategy,
  covers,
  windowAround,
  byteLengthOf as byteLength,
  type DocumentWindow,
  type LoadingStrategy,
} from '../model'

/**
 * One edit, expressed against the whole document rather than against a buffer.
 *
 * A window knows where it starts, so an edit inside it can be stated in the
 * document's own coordinates — which is what lets a save touch the bytes that
 * changed instead of rewriting the file.
 */
export interface DocumentDelta {
  /** Byte offset the replacement starts at. */
  readonly start: number
  /** Byte offset it ends at, exclusive. */
  readonly end: number
  /** Text to put there. */
  readonly text: string
}

/**
 * Opens documents too large to hold, a window at a time.
 *
 * The strategy is chosen from the document's size and the storage's abilities,
 * never from a setting: a file either fits or it does not, and the editor is in
 * a better position to know than the person opening it (ADR 034).
 *
 * Windows are aligned to line boundaries. A byte offset in a UTF-8 document
 * lands wherever it lands, and a window starting mid-character — or mid-tag —
 * would give the parser something that was never in the file.
 */
export class LargeDocumentService {
  /**
   * Creates the service.
   *
   * @param storage - Storage able to measure and read ranges.
   */
  public constructor(private readonly storage: RangedStorage) {}

  /**
   * Decides how a document should be opened.
   *
   * @param path - Document to weigh up.
   * @returns The strategy, and the size it was chosen from.
   */
  public async strategyFor(
    path: string,
  ): Promise<{ readonly strategy: LoadingStrategy; readonly bytes: number }> {
    if (!this.storage.capabilities.ranges) {
      return { strategy: 'whole', bytes: 0 }
    }
    const bytes = await this.storage.measure(path)
    return { strategy: chooseStrategy(bytes, true), bytes }
  }

  /**
   * Reads the window covering a position.
   *
   * @param path - Document to read.
   * @param at - Byte offset the reader is at.
   * @returns The window, with whole lines.
   */
  public async windowAt(path: string, at: number): Promise<DocumentWindow> {
    const totalBytes = await this.storage.measure(path)
    const wanted = windowAround(at, totalBytes)
    const raw = await this.storage.readRange(path, wanted.start, wanted.end)
    return alignToLines(raw, wanted.start, wanted.end, totalBytes)
  }

  /**
   * Reads a new window only when the position has left the old one.
   *
   * @param path - Document to read.
   * @param current - Window already loaded.
   * @param at - Byte offset the reader has moved to.
   * @returns The window to show, which is often the one already held.
   */
  public async windowFor(
    path: string,
    current: DocumentWindow,
    at: number,
  ): Promise<DocumentWindow> {
    return covers(current, at) ? current : this.windowAt(path, at)
  }

  /**
   * Saves an edit made inside a window.
   *
   * @param path - Document to change.
   * @param delta - What changed, in the document's own coordinates.
   */
  public async apply(path: string, delta: DocumentDelta): Promise<void> {
    await this.storage.replaceRange(path, delta.start, delta.end, delta.text)
  }

  /**
   * States an edited window as an edit of the document.
   *
   * @param window - Window as it was read.
   * @param edited - Text of the window after editing.
   * @returns The delta, or `null` when nothing changed.
   */
  public deltaOf(window: DocumentWindow, edited: string): DocumentDelta | null {
    if (edited === window.text) {
      return null
    }
    // Only the part that actually differs is sent. A window is half a megabyte
    // and a keystroke is one character; rewriting the window would make every
    // save proportional to the window rather than to the change.
    const head = commonPrefix(window.text, edited)
    const tail = commonSuffix(window.text, edited, head)
    return {
      start: window.start + byteLength(window.text.slice(0, head)),
      end: window.start + byteLength(window.text.slice(0, window.text.length - tail)),
      text: edited.slice(head, edited.length - tail),
    }
  }
}

/**
 * Trims a raw range back to whole lines.
 *
 * A newline is a single byte in UTF-8 and never appears inside a multi-byte
 * character, which makes it the one boundary that is safe to cut on.
 */
function alignToLines(raw: string, start: number, end: number, totalBytes: number): DocumentWindow {
  const head = start === 0 ? 0 : raw.indexOf('\n') + 1
  const tail = end >= totalBytes ? raw.length : raw.lastIndexOf('\n') + 1
  const text = raw.slice(head, Math.max(head, tail))
  return {
    start: start + byteLength(raw.slice(0, head)),
    end: start + byteLength(raw.slice(0, Math.max(head, tail))),
    text,
    totalBytes,
  }
}

/** How many characters two strings begin with in common. */
function commonPrefix(left: string, right: string): number {
  const limit = Math.min(left.length, right.length)
  let at = 0
  while (at < limit && left[at] === right[at]) {
    at += 1
  }
  return at
}

/** How many characters two strings end with in common, beyond the prefix. */
function commonSuffix(left: string, right: string, prefix: number): number {
  const limit = Math.min(left.length, right.length) - prefix
  let at = 0
  while (at < limit && left[left.length - 1 - at] === right[right.length - 1 - at]) {
    at += 1
  }
  return at
}
