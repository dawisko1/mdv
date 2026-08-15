import type { TimeSource, TraceFactory } from '../contracts'

/**
 * The high resolution counter, when the platform has one.
 *
 * Browsers and Node both expose `performance.now()`; anything else falls back
 * to the wall clock, which costs precision but never breaks a measurement.
 */
interface PerformanceLike {
  now(): number
}

/**
 * Time taken from the best source the platform offers.
 *
 * The edge builds this at boot, which is what lets a host with a better clock
 * — a mobile runtime, a test with a fake timer — supply its own without the
 * facade knowing.
 */
export class PlatformTimeSource implements TimeSource {
  /**
   * Creates the source.
   *
   * @param performance - High resolution counter, detected by default.
   */
  public constructor(private readonly performance: PerformanceLike | null = detectPerformance()) {}

  /** {@inheritDoc TimeSource.now} */
  public now(): number {
    return Date.now()
  }

  /** {@inheritDoc TimeSource.monotonic} */
  public monotonic(): number {
    return this.performance ? this.performance.now() : Date.now()
  }
}

/**
 * Time a test controls.
 */
export class FixedTimeSource implements TimeSource {
  /**
   * Creates the source.
   *
   * @param wall - Value returned by `now`.
   * @param counter - Value returned by `monotonic`.
   */
  public constructor(
    private wall = 1_700_000_000_000,
    private counter = 0,
  ) {}

  /** {@inheritDoc TimeSource.now} */
  public now(): number {
    return this.wall
  }

  /** {@inheritDoc TimeSource.monotonic} */
  public monotonic(): number {
    return this.counter
  }

  /**
   * Moves both clocks forward.
   *
   * @param milliseconds - Amount to advance by.
   */
  public advance(milliseconds: number): void {
    this.wall += milliseconds
    this.counter += milliseconds
  }
}

/**
 * Produces identifiers unique enough to correlate records.
 */
export class RandomTraceFactory implements TraceFactory {
  /** {@inheritDoc TraceFactory.create} */
  public create(): string {
    const random = globalThis.crypto?.randomUUID?.()
    return random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  }
}

/**
 * Produces predictable identifiers, for tests and stories.
 */
export class SequentialTraceFactory implements TraceFactory {
  private next = 0

  /**
   * Creates the factory.
   *
   * @param prefix - Text put before the counter.
   */
  public constructor(private readonly prefix = 'trace') {}

  /** {@inheritDoc TraceFactory.create} */
  public create(): string {
    this.next += 1
    return `${this.prefix}-${this.next}`
  }
}

/** Finds the platform's high resolution counter, if it has one. */
function detectPerformance(): PerformanceLike | null {
  const candidate = (globalThis as { performance?: PerformanceLike }).performance
  return candidate && typeof candidate.now === 'function' ? candidate : null
}
