import { TextDecoder } from 'node:util'

/** How the bytes of a text file spell its characters. */
export type TextEncodingName =
  'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be' | 'windows-1250' | 'windows-1252'

/** The mark some programs put in front of a text to say how it is encoded. */
const MARK = '\uFEFF'

/** Languages whose old Windows files are written in the Central European page. */
const CENTRAL_EUROPEAN = new Set(['bs', 'cs', 'hr', 'hu', 'pl', 'ro', 'sk', 'sl', 'sq'])

/** How much of a file is looked at to tell UTF-16 without a mark. */
const SAMPLE_BYTES = 4096

/**
 * Works out how a text file is encoded.
 *
 * A mark at the start settles it. Without one, UTF-16 shows as zero bytes on one
 * side of every other pair, and anything that is valid UTF-8 is UTF-8: text in
 * an older encoding practically never is by accident. What is left is an old
 * single-byte file, which carries no hint of its page, so the language of the
 * system decides.
 *
 * @param bytes - Whole contents of the file.
 * @param locale - Language of the system, used only for old single-byte files.
 * @returns The encoding to read, and later write, the file with.
 */
export function encodingOf(bytes: Buffer, locale: string = systemLocale()): TextEncodingName {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return 'utf-8-bom'
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return 'utf-16le'
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return 'utf-16be'
  }
  const wide = unmarkedUtf16(bytes)
  if (wide) {
    return wide
  }
  if (isUtf8(bytes)) {
    return 'utf-8'
  }
  return CENTRAL_EUROPEAN.has(locale.slice(0, 2).toLowerCase()) ? 'windows-1250' : 'windows-1252'
}

/**
 * Reads the text out of a file's bytes, without its byte order mark.
 *
 * The mark describes the file and is not part of what it says. Left in, it sits
 * in front of the first `#` and stops it from being a heading.
 *
 * @param bytes - Whole contents of the file.
 * @param locale - Language of the system, used only for old single-byte files.
 * @returns The text.
 */
export function decodeText(bytes: Buffer, locale?: string): string {
  const encoding = encodingOf(bytes, locale)
  const text = decodeAs(bytes, encoding)
  return text.startsWith(MARK) ? text.slice(MARK.length) : text
}

/**
 * Turns text into the bytes of a file.
 *
 * @param text - Text to store.
 * @param previous - What the file holds now, whose encoding and mark are kept;
 * absent for a new file, which is written as UTF-8.
 * @param locale - Language of the system, used only for old single-byte files.
 * @returns The bytes. A character an old encoding has no byte for makes the file
 * UTF-8: changing the encoding loses nothing, a question mark in its place would.
 */
export function encodeText(text: string, previous?: Buffer, locale?: string): Buffer {
  const encoding = previous ? encodingOf(previous, locale) : 'utf-8'
  switch (encoding) {
    case 'utf-8':
      return Buffer.from(text, 'utf8')
    case 'utf-8-bom':
      return Buffer.from(MARK + text, 'utf8')
    case 'utf-16le':
    case 'utf-16be': {
      const marked = previous !== undefined && decodeAs(previous, encoding).startsWith(MARK)
      const bytes = Buffer.from(marked ? MARK + text : text, 'utf16le')
      return encoding === 'utf-16be' ? bytes.swap16() : bytes
    }
    default:
      return singleByte(text, encoding) ?? Buffer.from(text, 'utf8')
  }
}

/** Decodes bytes in a known encoding, mark included. */
function decodeAs(bytes: Buffer, encoding: TextEncodingName): string {
  const label = encoding === 'utf-8-bom' ? 'utf-8' : encoding
  return new TextDecoder(label, { ignoreBOM: true }).decode(bytes)
}

/** Whether every byte belongs to a well-formed UTF-8 character. */
function isUtf8(bytes: Buffer): boolean {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

/** Recognises UTF-16 by the zero bytes that plain letters leave in it. */
function unmarkedUtf16(bytes: Buffer): 'utf-16le' | 'utf-16be' | null {
  const length = Math.min(bytes.length, SAMPLE_BYTES)
  if (length < 4 || bytes.length % 2 !== 0) {
    return null
  }
  const zeros = [0, 0]
  for (let at = 0; at < length; at += 1) {
    if (bytes[at] === 0) {
      zeros[at % 2] = (zeros[at % 2] ?? 0) + 1
    }
  }
  const [high = 0, low = 0] = zeros
  const many = length / 8
  if (low > many && high === 0) {
    return 'utf-16le'
  }
  return high > many && low === 0 ? 'utf-16be' : null
}

/** Encodes text in a single-byte page, or null when a character is not in it. */
function singleByte(text: string, encoding: TextEncodingName): Buffer | null {
  const page = decodeAs(Buffer.from(Array.from({ length: 256 }, (_none, byte) => byte)), encoding)
  const byteOf = new Map(Array.from(page, (character, byte) => [character, byte]))
  const bytes = Buffer.alloc(text.length)
  for (let at = 0; at < text.length; at += 1) {
    const byte = byteOf.get(text.charAt(at))
    if (byte === undefined) {
      return null
    }
    bytes[at] = byte
  }
  return bytes
}

/** The language the system runs in. */
function systemLocale(): string {
  return Intl.DateTimeFormat().resolvedOptions().locale
}
