import type { RangedStorage } from '@xmled/editor'
import type { StorageDriver } from '@xmled/storage'

/**
 * Adapts a storage driver to the narrow range access the editor asks for.
 *
 * The editor needs four operations and no notion of folders, intents or
 * refusals; a driver offers all of it. This is the only place that knows both,
 * which is what keeps "can this document be opened in windows?" a question
 * about the storage rather than a dependency on it (ADR 034).
 *
 * A driver whose `ranges` capability is false leaves the three methods
 * unimplemented, so they are guarded rather than assumed.
 */
export class DriverRanges implements RangedStorage {
  /**
   * Creates the adapter.
   *
   * @param driver - Driver the host bound.
   */
  public constructor(private readonly driver: StorageDriver) {}

  /** {@inheritDoc @xmled/editor#RangedStorage.capabilities} */
  public get capabilities(): { readonly ranges: boolean } {
    // Both the flag and the methods: a driver that claims the capability and
    // does not implement it would fail far from here.
    return {
      ranges:
        this.driver.capabilities.ranges &&
        typeof this.driver.measure === 'function' &&
        typeof this.driver.readRange === 'function' &&
        typeof this.driver.replaceRange === 'function',
    }
  }

  /** {@inheritDoc @xmled/editor#RangedStorage.measure} */
  public async measure(path: string): Promise<number> {
    return (await this.driver.measure?.(path)) ?? 0
  }

  /** {@inheritDoc @xmled/editor#RangedStorage.readRange} */
  public async readRange(path: string, start: number, end: number): Promise<string> {
    return (await this.driver.readRange?.(path, start, end)) ?? ''
  }

  /** {@inheritDoc @xmled/editor#RangedStorage.replaceRange} */
  public async replaceRange(path: string, start: number, end: number, text: string): Promise<void> {
    await this.driver.replaceRange?.(path, start, end, text)
  }
}
