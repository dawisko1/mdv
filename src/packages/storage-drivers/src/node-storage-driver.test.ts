/**
 * These touch a real disk, so they run in the Node environment.
 *
 * @jest-environment node
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NodeStorageDriver } from './node-storage-driver'

let root = ''

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'xmled-ranges-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** Writes a file and hands back a driver confined to the folder. */
async function withFile(contents: string): Promise<{ driver: NodeStorageDriver; path: string }> {
  const path = join(root, 'document.xml')
  await writeFile(path, contents, 'utf8')
  return { driver: new NodeStorageDriver({ root }), path }
}

describe('measuring a file', () => {
  it('reports its length in bytes without reading it', async () => {
    const { driver, path } = await withFile('<a>hello</a>')

    expect(await driver.measure(path)).toBe(12)
  })

  it('counts bytes rather than characters', async () => {
    // The offsets a window is built from are byte offsets, so a document with
    // anything outside ASCII would be measured wrongly by counting characters.
    const { driver, path } = await withFile('<a>héllo — ok</a>')

    expect(await driver.measure(path)).toBe(Buffer.byteLength('<a>héllo — ok</a>', 'utf8'))
  })
})

describe('reading part of a file', () => {
  it('reads exactly the range asked for', async () => {
    const { driver, path } = await withFile('0123456789')

    expect(await driver.readRange(path, 2, 6)).toBe('2345')
  })

  it('reads to the end when the range runs past it', async () => {
    const { driver, path } = await withFile('0123456789')

    expect(await driver.readRange(path, 8, 100)).toBe('89')
  })

  it('drops a character the range cut in half rather than corrupting it', async () => {
    const text = 'aé b'
    const { driver, path } = await withFile(text)

    // `é` is two bytes; starting at the second one would decode to a
    // replacement character, which is a silent corruption of what is shown.
    const cut = await driver.readRange(path, 2, Buffer.byteLength(text, 'utf8'))

    expect(cut).toBe(' b')
    expect(cut).not.toContain('�')
  })

  it('drops a character cut in half at the end too', async () => {
    const { driver, path } = await withFile('aéb')

    expect(await driver.readRange(path, 0, 2)).toBe('a')
  })
})

describe('replacing part of a file', () => {
  it('replaces a range of the same length in place', async () => {
    const { driver, path } = await withFile('<a>hello</a>')

    await driver.replaceRange(path, 3, 8, 'world')

    expect(await readFile(path, 'utf8')).toBe('<a>world</a>')
  })

  it('shifts the tail when the replacement is longer', async () => {
    const { driver, path } = await withFile('<a>hi</a>')

    await driver.replaceRange(path, 3, 5, 'hello')

    expect(await readFile(path, 'utf8')).toBe('<a>hello</a>')
  })

  it('truncates when the replacement is shorter', async () => {
    const { driver, path } = await withFile('<a>hello</a>')

    await driver.replaceRange(path, 3, 8, 'hi')

    // Without the truncate the old tail would still be sitting past the end.
    expect(await readFile(path, 'utf8')).toBe('<a>hi</a>')
  })

  it('deletes a range', async () => {
    const { driver, path } = await withFile('<a>hello</a>')

    await driver.replaceRange(path, 3, 8, '')

    expect(await readFile(path, 'utf8')).toBe('<a></a>')
  })

  it('leaves everything outside the range untouched', async () => {
    const filler = 'x'.repeat(5000)
    const { driver, path } = await withFile(`${filler}MARK${filler}`)

    await driver.replaceRange(path, 5000, 5004, 'kept')

    expect(await readFile(path, 'utf8')).toBe(`${filler}kept${filler}`)
  })
})

describe('what the driver says it can do', () => {
  it('reports that it can serve ranges', async () => {
    const { driver } = await withFile('<a />')

    expect(driver.capabilities.ranges).toBe(true)
  })

  it('still refuses a path outside the workspace', async () => {
    const { driver } = await withFile('<a />')

    await expect(driver.measure(join(root, '..', 'escape.xml'))).rejects.toThrow('outside')
  })
})
