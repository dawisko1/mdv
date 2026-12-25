import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NodeStorageDriver } from './node-storage-driver'
import { decodeText, encodeText, encodingOf } from './text-encoding'

const TEXT = '# Zażółć\n\n**gęślą** jaźń\n'

/** “# Zażółć” as an old Polish Windows program saved it. */
const OLD_POLISH = Buffer.from([0x23, 0x20, 0x5a, 0x61, 0xbf, 0xf3, 0xb3, 0xe6, 0x0a])

const FILES: readonly (readonly [string, Buffer])[] = [
  ['utf-8', Buffer.from(TEXT)],
  ['utf-8-bom', Buffer.from(`\uFEFF${TEXT}`)],
  ['utf-16le', Buffer.from(`\uFEFF${TEXT}`, 'utf16le')],
  ['utf-16be', Buffer.from(`\uFEFF${TEXT}`, 'utf16le').swap16()],
]

describe('reading a file as what it is', () => {
  it.each(FILES)('reads %s, without its mark', (encoding, bytes) => {
    expect(encodingOf(bytes)).toBe(encoding)
    expect(decodeText(bytes)).toBe(TEXT)
  })

  it('recognises UTF-16 that carries no mark', () => {
    expect(decodeText(Buffer.from(TEXT, 'utf16le'))).toBe(TEXT)
  })

  it('reads an old single-byte file in the page of the system language', () => {
    expect(decodeText(OLD_POLISH, 'pl-PL')).toBe('# Zażółć\n')
    expect(decodeText(Buffer.from([0x63, 0x61, 0x66, 0xe9]), 'fr-FR')).toBe('café')
  })

  it('reads an empty file', () => {
    expect(decodeText(Buffer.alloc(0))).toBe('')
  })
})

describe('writing a file back as what it was', () => {
  it.each(FILES)('returns %s byte for byte', (_encoding, bytes) => {
    expect(encodeText(decodeText(bytes), bytes).equals(bytes)).toBe(true)
  })

  it('returns an old single-byte file byte for byte', () => {
    const text = decodeText(OLD_POLISH, 'pl')

    expect(encodeText(text, OLD_POLISH, 'pl').equals(OLD_POLISH)).toBe(true)
  })

  it('becomes UTF-8 rather than lose a character the old page lacks', () => {
    const written = encodeText('# Zażółć 🚀\n', OLD_POLISH, 'pl')

    expect(decodeText(written, 'pl')).toBe('# Zażółć 🚀\n')
  })

  it('writes a new file as UTF-8', () => {
    expect(encodeText(TEXT).equals(Buffer.from(TEXT))).toBe(true)
  })
})

describe('the same, through files on disk', () => {
  let folder = ''
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mdv-encoding-'))
  })
  afterEach(() => rm(folder, { recursive: true }))

  it.each(FILES)('opens, edits and saves %s', async (encoding, bytes) => {
    const path = join(folder, 'note.md')
    await writeFile(path, bytes)
    const driver = new NodeStorageDriver({ root: folder })

    const text = await driver.read(path)
    await driver.write(path, `${text}ąę\n`)

    expect(text).toBe(TEXT)
    expect(encodingOf(await readFile(path))).toBe(encoding)
    expect(await driver.read(path)).toBe(`${TEXT}ąę\n`)
  })
})
