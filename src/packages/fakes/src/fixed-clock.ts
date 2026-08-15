import type { ClockPort } from '@xmled/common'

/**
 * Clock returning a value the caller controls.
 */
export class FixedClock implements ClockPort {
  /**
   * Creates the clock.
   *
   * @param current - Milliseconds since the epoch returned by `now`.
   */
  public constructor(public current = 1_700_000_000_000) {}

  /** {@inheritDoc @xmled/common#ClockPort.now} */
  public now(): number {
    return this.current
  }

  /**
   * Moves the clock forward.
   *
   * @param milliseconds - Amount to add to the current time.
   */
  public advance(milliseconds: number): void {
    this.current += milliseconds
  }
}
