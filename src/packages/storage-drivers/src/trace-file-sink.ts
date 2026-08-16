import {
  traceDocument,
  type ProfileSink,
  type ProfileSpan,
} from '@xmled/observability/abstractions'
import type { StorageDriver } from '@xmled/storage/abstractions'

/**
 * Settings of a file-backed profile.
 */
export interface TraceFileSinkOptions {
  /** Where the profile is written. */
  readonly path: string
}

/**
 * Writes the profile to a file, through a storage driver.
 *
 * Going through a driver rather than through `node:fs` is what lets the same
 * sink write to a disk on the desktop and to a connected storage in a browser.
 * It also keeps this package's main entry free of Node (ADR 024).
 *
 * The whole document is rewritten on every flush rather than appended to,
 * because the driver contract offers no append and a Trace Event file has to
 * close its array to be valid. Profiles are a development tool measured in
 * thousands of spans, so a rewrite is cheaper than the contract it would take
 * to avoid one.
 */
export class TraceFileSink implements ProfileSink {
  /** {@inheritDoc @xmled/observability#ProfileSink.name} */
  public readonly name = 'trace-file'

  private readonly written: ProfileSpan[] = []

  /**
   * Creates the sink.
   *
   * @param driver - Storage the profile is written through.
   * @param options - Where to write it.
   */
  public constructor(
    private readonly driver: StorageDriver,
    private readonly options: TraceFileSinkOptions,
  ) {}

  /** {@inheritDoc @xmled/observability#ProfileSink.write} */
  public async write(spans: readonly ProfileSpan[]): Promise<void> {
    this.written.push(...spans)
    await this.driver.write(this.options.path, traceDocument(this.written))
  }
}
