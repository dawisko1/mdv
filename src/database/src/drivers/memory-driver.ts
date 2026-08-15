import type { SchemaOperations } from '../contracts'
import type { Collection, Criteria, PersistenceDriver, Record_ } from './driver'

/**
 * Driver holding everything in memory.
 *
 * Not a test double bolted on afterwards: it is the proof that the layer above
 * the driver is engine-agnostic. A repository that runs here and on SQL is a
 * repository that never learned SQL.
 */
export class MemoryDriver implements PersistenceDriver {
  /** {@inheritDoc PersistenceDriver.name} */
  public readonly name = 'memory'

  /**
   * Schema operations, which an engine without a schema can ignore.
   *
   * Collections spring into existence on first use, so creating one is a no-op
   * and dropping one empties it.
   */
  public readonly schema: SchemaOperations = {
    create: async (table: string) => {
      this.records(table)
    },
    drop: async (table: string) => {
      this.collections.delete(table)
    },
    raw: async () => undefined,
  }

  private readonly collections = new Map<string, Record_[]>()

  /** {@inheritDoc PersistenceDriver.collection} */
  public collection<T extends Record_>(name: string): Collection<T> {
    return new MemoryCollection<T>(this.records(name) as T[])
  }

  /**
   * Runs a unit of work, restoring every collection when it throws.
   *
   * @param work - Operations to run together.
   * @returns The value the unit of work produced.
   */
  public async transaction<T>(work: () => Promise<T>): Promise<T> {
    const backup = new Map([...this.collections].map(([name, rows]) => [name, [...rows]]))
    try {
      return await work()
    } catch (failure) {
      // Collections already handed out hold a reference to their backing list,
      // so the contents are restored in place rather than by replacing the
      // map entries — otherwise an open collection keeps the failed writes.
      for (const [name, rows] of this.collections) {
        rows.length = 0
        rows.push(...(backup.get(name) ?? []))
      }
      throw failure
    }
  }

  /** {@inheritDoc PersistenceDriver.close} */
  public async close(): Promise<void> {
    this.collections.clear()
  }

  /** Reads, creating on demand, the records of a collection. */
  private records(name: string): Record_[] {
    const existing = this.collections.get(name)
    if (existing) {
      return existing
    }
    const created: Record_[] = []
    this.collections.set(name, created)
    return created
  }
}

/**
 * One list of records, addressed as a collection.
 *
 * @typeParam T - Shape of the stored record.
 */
class MemoryCollection<T extends Record_> implements Collection<T> {
  /**
   * Creates the collection.
   *
   * @param records - Backing list, shared with the driver.
   */
  public constructor(private readonly records: T[]) {}

  /** {@inheritDoc Collection.find} */
  public async find(criteria: Criteria<T> = {}): Promise<T[]> {
    const matched = this.records.filter((record) => matches(record, criteria.where))
    const ordered = criteria.orderBy ? sort(matched, criteria.orderBy) : matched
    return criteria.limit === undefined ? [...ordered] : ordered.slice(0, criteria.limit)
  }

  /** {@inheritDoc Collection.findOne} */
  public async findOne(criteria: Criteria<T> = {}): Promise<T | null> {
    return (await this.find({ ...criteria, limit: 1 }))[0] ?? null
  }

  /** {@inheritDoc Collection.insert} */
  public async insert(record: Partial<T>): Promise<void> {
    this.records.push({ id: this.records.length + 1, ...record } as unknown as T)
  }

  /** {@inheritDoc Collection.upsert} */
  public async upsert(
    record: Partial<T>,
    conflictOn: readonly (keyof T & string)[],
  ): Promise<void> {
    const key = Object.fromEntries(conflictOn.map((field) => [field, record[field]]))
    const index = this.records.findIndex((existing) => matches(existing, key as Partial<T>))
    if (index < 0) {
      await this.insert(record)
      return
    }
    this.records[index] = { ...this.records[index], ...record } as T
  }

  /** {@inheritDoc Collection.update} */
  public async update(where: Partial<T>, changes: Partial<T>): Promise<void> {
    this.records.forEach((record, index) => {
      if (matches(record, where)) {
        this.records[index] = { ...record, ...changes }
      }
    })
  }

  /** {@inheritDoc Collection.remove} */
  public async remove(where: Partial<T>): Promise<void> {
    for (let index = this.records.length - 1; index >= 0; index -= 1) {
      if (matches(this.records[index] as T, where)) {
        this.records.splice(index, 1)
      }
    }
  }

  /** {@inheritDoc Collection.count} */
  public async count(where: Partial<T> = {}): Promise<number> {
    return this.records.filter((record) => matches(record, where)).length
  }
}

/** Tests a record against an equality filter. */
function matches<T extends Record_>(record: T, where: Partial<T> = {}): boolean {
  return Object.entries(where).every(([field, value]) => record[field] === value)
}

/** Orders records by one field. */
function sort<T extends Record_>(
  records: readonly T[],
  order: NonNullable<Criteria<T>['orderBy']>,
): T[] {
  const direction = order.direction === 'desc' ? -1 : 1
  return [...records].sort((left, right) => {
    const a = left[order.field]
    const b = right[order.field]
    if (a === b) {
      return 0
    }
    return ((a as number) > (b as number) ? 1 : -1) * direction
  })
}
