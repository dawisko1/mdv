import { EventBus, Events } from '@xmled/events'
import { MemoryLogDriver, FixedTimeSource, Logger } from '@xmled/observability'
import { MemoryStorageDriver } from '@xmled/storage-drivers'
import { StorageFacade, StorageService, NodeService } from '@xmled/storage'
import type { StorageChange } from '@xmled/storage'

interface Harness {
  readonly storage: StorageFacade
  readonly driver: MemoryStorageDriver
  readonly records: MemoryLogDriver
  readonly changes: StorageChange[]
  readonly events: EventBus
  readonly announced: string[]
}

function harness(documents: Record<string, string> = {}): Harness {
  const driver = new MemoryStorageDriver({
    '/w/guide.xml': '<guide />',
    '/w/notes/one.xml': '<one />',
    '/w/notes/two.xml': '<two />',
    ...documents,
  })
  const records = new MemoryLogDriver()
  const logger = new Logger(
    records,
    new FixedTimeSource(),
    { create: () => 'trace' },
    { severity: 'debug', scope: 'test' },
  )
  const events = new EventBus(logger)
  const storage = new StorageFacade(
    new StorageService(driver, new NodeService(driver), logger, events),
    driver,
  )
  const changes: StorageChange[] = []
  storage.changes.subscribe((change) => changes.push(change))
  const announced: string[] = []
  events.subscribe(Events.NodeCreated, ({ node }) => announced.push(`created:${node.path}`))
  events.subscribe(Events.NodeMoved, ({ node }) => announced.push(`moved:${node.path}`))
  events.subscribe(Events.NodeRemoved, ({ path }) => announced.push(`removed:${path}`))
  return { storage, driver, records, changes, events, announced }
}

describe('creating a node', () => {
  it('creates a file with the contents it was given', async () => {
    const { storage, driver } = harness()

    const created = await storage.create({
      parentPath: '/w',
      name: 'fresh.xml',
      kind: 'file',
      contents: '<fresh />',
    })

    expect(created.ok && created.value.path).toBe('/w/fresh.xml')
    expect(await driver.read('/w/fresh.xml')).toBe('<fresh />')
  })

  it('creates a folder that then accepts children', async () => {
    const { storage } = harness()

    await storage.create({ parentPath: '/w', name: 'drafts', kind: 'folder' })
    const inside = await storage.create({
      parentPath: '/w/drafts',
      name: 'a.xml',
      kind: 'file',
      contents: '<a />',
    })

    expect(inside.ok).toBe(true)
    expect((await storage.children('/w')).map((node) => node.name)).toContain('drafts')
  })

  it('refuses a name that already exists', async () => {
    const { storage } = harness()

    const created = await storage.create({ parentPath: '/w', name: 'guide.xml', kind: 'file' })

    expect(created.ok).toBe(false)
    expect(!created.ok && created.error.reason).toBe('already-exists')
  })

  it('refuses a name carrying a path separator', async () => {
    const { storage } = harness()

    const created = await storage.create({ parentPath: '/w', name: 'a/b.xml', kind: 'file' })

    expect(!created.ok && created.error.reason).toBe('illegal-name')
  })

  it('refuses an empty name', async () => {
    const { storage } = harness()

    const created = await storage.create({ parentPath: '/w', name: '   ', kind: 'file' })

    expect(!created.ok && created.error.reason).toBe('empty-name')
  })

  it('accepts the spaces and hyphens an ordinary document name carries', async () => {
    const { storage } = harness()

    const created = await storage.create({
      parentPath: '/w',
      name: 'my release-notes.xml',
      kind: 'file',
    })

    expect(created.ok).toBe(true)
  })
})

describe('renaming a node', () => {
  it('moves the file to its new name', async () => {
    const { storage, driver } = harness()

    const renamed = await storage.rename({ path: '/w/guide.xml', name: 'manual.xml' }, 'file')

    expect(renamed.ok && renamed.value.path).toBe('/w/manual.xml')
    expect(await driver.exists('/w/guide.xml')).toBe(false)
    expect(await driver.read('/w/manual.xml')).toBe('<guide />')
  })

  it('takes the children of a renamed folder with it', async () => {
    const { storage, driver } = harness()

    await storage.rename({ path: '/w/notes', name: 'archive' }, 'folder')

    expect(await driver.read('/w/archive/one.xml')).toBe('<one />')
    expect(await driver.exists('/w/notes/one.xml')).toBe(false)
  })

  it('refuses a name already taken in the same folder', async () => {
    const { storage } = harness()

    const renamed = await storage.rename({ path: '/w/notes/one.xml', name: 'two.xml' }, 'file')

    expect(!renamed.ok && renamed.error.reason).toBe('already-exists')
  })

  it('reports a node that is no longer there', async () => {
    const { storage } = harness()

    const renamed = await storage.rename({ path: '/w/gone.xml', name: 'other.xml' }, 'file')

    expect(!renamed.ok && renamed.error.reason).toBe('not-found')
  })
})

describe('moving a node', () => {
  it('puts the file in the destination folder', async () => {
    const { storage, driver } = harness()

    const moved = await storage.move({ path: '/w/guide.xml', destination: '/w/notes' }, 'file')

    expect(moved.ok && moved.value.path).toBe('/w/notes/guide.xml')
    expect(await driver.read('/w/notes/guide.xml')).toBe('<guide />')
  })

  it('refuses to move a folder into itself', async () => {
    const { storage } = harness()

    const moved = await storage.move({ path: '/w/notes', destination: '/w/notes' }, 'folder')

    expect(!moved.ok && moved.error.reason).toBe('into-itself')
  })

  it('refuses to move a folder into its own child', async () => {
    const { storage } = harness()
    await storage.create({ parentPath: '/w/notes', name: 'deep', kind: 'folder' })

    const moved = await storage.move({ path: '/w/notes', destination: '/w/notes/deep' }, 'folder')

    expect(!moved.ok && moved.error.reason).toBe('into-itself')
    expect(await storage.exists('/w/notes/one.xml')).toBe(true)
  })

  it('refuses when the destination already holds that name', async () => {
    const { storage } = harness({ '/w/notes/guide.xml': '<other />' })

    const moved = await storage.move({ path: '/w/guide.xml', destination: '/w/notes' }, 'file')

    expect(!moved.ok && moved.error.reason).toBe('already-exists')
  })
})

describe('removing a node', () => {
  it('removes a file', async () => {
    const { storage, driver } = harness()

    await storage.remove({ path: '/w/guide.xml' }, 'file')

    expect(await driver.exists('/w/guide.xml')).toBe(false)
  })

  it('removes a folder with everything below it', async () => {
    const { storage, driver } = harness()

    await storage.remove({ path: '/w/notes' }, 'folder')

    expect(await driver.exists('/w/notes/one.xml')).toBe(false)
  })

  it('reports a node that is no longer there', async () => {
    const { storage } = harness()

    const removed = await storage.remove({ path: '/w/gone.xml' }, 'file')

    expect(!removed.ok && removed.error.reason).toBe('not-found')
  })
})

describe('a storage that fails', () => {
  it('reports a failed write as a refusal rather than throwing', async () => {
    const { storage, driver } = harness()
    jest.spyOn(driver, 'write').mockRejectedValue(new Error('403 Forbidden'))

    const created = await storage.create({ parentPath: '/w', name: 'fresh.xml', kind: 'file' })

    // Thrown from an event handler this became an unhandled rejection the
    // browser discarded, so a failing request looked like nothing happening.
    expect(created.ok).toBe(false)
    expect(!created.ok && created.error.reason).toBe('failed')
    expect(!created.ok && created.error.message).toContain('403')
  })

  it('reports a failure while working out what to do', async () => {
    const { storage, driver } = harness()
    jest.spyOn(driver, 'exists').mockRejectedValue(new Error('network down'))

    const created = await storage.create({ parentPath: '/w', name: 'fresh.xml', kind: 'file' })

    // Planning asks the storage what is already there, which on a remote
    // storage is the request most likely to fail.
    expect(!created.ok && created.error.reason).toBe('failed')
  })

  it('reports a failed move, and announces nothing', async () => {
    const { storage, driver, announced } = harness()
    jest.spyOn(driver, 'move').mockRejectedValue(new Error('device busy'))

    const moved = await storage.move({ path: '/w/guide.xml', destination: '/w/notes' }, 'file')

    expect(!moved.ok && moved.error.reason).toBe('failed')
    expect(announced).toEqual([])
  })

  it('records the failure, so it is not only the user who hears about it', async () => {
    const { storage, driver, records } = harness()
    jest.spyOn(driver, 'write').mockRejectedValue(new Error('403 Forbidden'))

    await storage.create({ parentPath: '/w', name: 'fresh.xml', kind: 'file' })

    expect(records.records.some((record) => record.severity === 'error')).toBe(true)
  })
})

describe('what the domain announces and records', () => {
  it('announces every change', async () => {
    const { storage, changes } = harness()

    await storage.create({ parentPath: '/w', name: 'a.xml', kind: 'file' })
    await storage.rename({ path: '/w/a.xml', name: 'b.xml' }, 'file')
    await storage.move({ path: '/w/b.xml', destination: '/w/notes' }, 'file')
    await storage.remove({ path: '/w/notes/b.xml' }, 'file')

    expect(changes.map((change) => change.kind)).toEqual(['created', 'renamed', 'moved', 'removed'])
  })

  it('announces every change on the bus, for whoever is listening', async () => {
    const { storage, announced } = harness()

    await storage.create({ parentPath: '/w', name: 'a.xml', kind: 'file' })
    await storage.rename({ path: '/w/a.xml', name: 'b.xml' }, 'file')
    await storage.remove({ path: '/w/b.xml' }, 'file')

    expect(announced).toEqual(['created:/w/a.xml', 'moved:/w/b.xml', 'removed:/w/b.xml'])
  })

  it('carries on when a subscriber throws, because a bystander is not load-bearing', async () => {
    const { storage, events, announced } = harness()
    events.subscribe(Events.NodeCreated, () => {
      throw new Error('a listener went wrong')
    })

    const created = await storage.create({ parentPath: '/w', name: 'a.xml', kind: 'file' })

    expect(created.ok).toBe(true)
    expect(announced).toContain('created:/w/a.xml')
  })

  it('measures every operation through the instrument', async () => {
    const { storage, records } = harness()

    await storage.create({ parentPath: '/w', name: 'a.xml', kind: 'file' })

    expect(records.records.map((record) => record.operation)).toContain('storage.create')
  })

  it('records a refusal as a warning rather than throwing', async () => {
    const { storage, records } = harness()

    await storage.create({ parentPath: '/w', name: 'guide.xml', kind: 'file' })

    expect(records.records.some((record) => record.severity === 'warning')).toBe(true)
  })

  it('lists folders before files, each group by name', async () => {
    const { storage } = harness({ '/w/alpha.xml': '<a />' })

    expect((await storage.children('/w')).map((node) => node.name)).toEqual([
      'notes',
      'alpha.xml',
      'guide.xml',
    ])
  })
})

describe('opening a folder', () => {
  it('opens a folder that exists and announces it', async () => {
    const { storage, changes } = harness()

    const opened = await storage.openFolder({ path: '/w/notes' })

    expect(opened.ok && opened.value.label).toBe('notes')
    expect(storage.roots).toHaveLength(1)
    expect(changes.some((change) => change.kind === 'root-opened')).toBe(true)
  })

  it('refuses a folder that is not there', async () => {
    const { storage } = harness()

    const opened = await storage.openFolder({ path: '/w/absent' })

    expect(!opened.ok && opened.error.reason).toBe('not-found')
  })

  it('reports no folder when the driver cannot ask for one', async () => {
    const { storage } = harness()

    const opened = await storage.openFolder({})

    expect(opened.ok).toBe(false)
  })
})
