import { NodeSqliteConnection } from '@xmled/testing'
import { MemoryDriver } from './memory-driver'
import { SqlDriver } from './sql-driver'
import type { PersistenceDriver } from './driver'

interface Note {
  readonly id?: number
  readonly title: string
  readonly rank: number
  readonly [field: string]: unknown
}

/** Opens a driver with a `notes` collection ready to use. */
async function openNotes(driver: PersistenceDriver): Promise<PersistenceDriver> {
  await driver.schema.create('notes', (table) => {
    table.id()
    table.string('title').unique()
    table.integer('rank')
  })
  return driver
}

const drivers: readonly [string, () => Promise<PersistenceDriver>][] = [
  ['memory', () => openNotes(new MemoryDriver())],
  ['sqlite', () => openNotes(new SqlDriver(new NodeSqliteConnection(), 'sqlite'))],
]

/*
 * One suite, every engine. A driver that passes this is interchangeable with
 * the others, which is the whole claim the repositories rest on (ADR 017).
 */
describe.each(drivers)('the %s driver', (_name, open) => {
  it('stores and reads a record back', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')

    await notes.insert({ title: 'first', rank: 2 })

    expect(await notes.findOne({ where: { title: 'first' } })).toMatchObject({
      title: 'first',
      rank: 2,
    })
    await driver.close()
  })

  it('reports nothing for a record that does not exist', async () => {
    const driver = await open()

    expect(
      await driver.collection<Note>('notes').findOne({ where: { title: 'absent' } }),
    ).toBeNull()
    await driver.close()
  })

  it('orders and limits', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')
    await notes.insert({ title: 'a', rank: 3 })
    await notes.insert({ title: 'b', rank: 1 })
    await notes.insert({ title: 'c', rank: 2 })

    const descending = await notes.find({ orderBy: { field: 'rank', direction: 'desc' } })
    expect(descending.map((note) => note.title)).toEqual(['a', 'c', 'b'])

    const top = await notes.find({ orderBy: { field: 'rank' }, limit: 2 })
    expect(top.map((note) => note.title)).toEqual(['b', 'c'])
    await driver.close()
  })

  it('counts what matches', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')
    await notes.insert({ title: 'a', rank: 1 })
    await notes.insert({ title: 'b', rank: 1 })
    await notes.insert({ title: 'c', rank: 9 })

    expect(await notes.count()).toBe(3)
    expect(await notes.count({ rank: 1 })).toBe(2)
    await driver.close()
  })

  it('updates only the matching records', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')
    await notes.insert({ title: 'a', rank: 1 })
    await notes.insert({ title: 'b', rank: 1 })

    await notes.update({ title: 'a' }, { rank: 5 })

    expect(await notes.findOne({ where: { title: 'a' } })).toMatchObject({ rank: 5 })
    expect(await notes.findOne({ where: { title: 'b' } })).toMatchObject({ rank: 1 })
    await driver.close()
  })

  it('removes what matches', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')
    await notes.insert({ title: 'a', rank: 1 })
    await notes.insert({ title: 'b', rank: 2 })

    await notes.remove({ title: 'a' })

    expect(await notes.count()).toBe(1)
    await driver.close()
  })

  it('replaces on conflict rather than duplicating', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')

    await notes.upsert({ title: 'once', rank: 1 }, ['title'])
    await notes.upsert({ title: 'once', rank: 7 }, ['title'])

    expect(await notes.count()).toBe(1)
    expect(await notes.findOne({ where: { title: 'once' } })).toMatchObject({ rank: 7 })
    await driver.close()
  })

  it('rolls a failed unit of work back', async () => {
    const driver = await open()
    const notes = driver.collection<Note>('notes')

    await expect(
      driver.transaction(async () => {
        await notes.insert({ title: 'ghost', rank: 1 })
        throw new Error('deliberate failure')
      }),
    ).rejects.toThrow('deliberate failure')

    expect(await notes.count()).toBe(0)
    await driver.close()
  })

  it('names its engine', async () => {
    const driver = await open()

    expect(driver.name).toBe(_name)
    await driver.close()
  })
})
