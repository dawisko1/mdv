/** A colour broken into its parts, so it can be mixed. */
interface Channels {
  readonly r: number
  readonly g: number
  readonly b: number
}

/**
 * Reads a `#rgb` or `#rrggbb` colour.
 *
 * @param hex - Colour to read.
 * @returns The channels, black when the text is not a colour.
 */
function channelsOf(hex: string): Channels {
  const value = hex.replace('#', '')
  const full =
    value.length === 3
      ? value
          .split('')
          .map((part) => part + part)
          .join('')
      : value
  const parsed = Number.parseInt(full.slice(0, 6), 16)
  return Number.isNaN(parsed)
    ? { r: 0, g: 0, b: 0 }
    : { r: (parsed >> 16) & 255, g: (parsed >> 8) & 255, b: parsed & 255 }
}

/** Renders channels back to `#rrggbb`. */
function hexOf({ r, g, b }: Channels): string {
  const part = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`
}

/**
 * Blends two colours.
 *
 * @param from - Colour at `amount` of zero.
 * @param to - Colour at `amount` of one.
 * @param amount - How far towards `to`, between zero and one.
 * @returns The blended colour.
 */
export function mix(from: string, to: string, amount: number): string {
  const a = channelsOf(from)
  const b = channelsOf(to)
  const t = Math.max(0, Math.min(1, amount))
  return hexOf({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  })
}

/**
 * Expresses a colour as `r g b`, for use inside `rgb(… / …)`.
 *
 * @param hex - Colour to express.
 * @returns The three channels, space separated.
 */
export function channels(hex: string): string {
  const { r, g, b } = channelsOf(hex)
  return `${r} ${g} ${b}`
}

/**
 * Relative luminance, as the WCAG contrast formula defines it.
 *
 * @param hex - Colour to measure.
 * @returns Luminance between zero and one.
 */
export function luminance(hex: string): number {
  const { r, g, b } = channelsOf(hex)
  const channel = (value: number): number => {
    const scaled = value / 255
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/**
 * Contrast ratio between two colours.
 *
 * Used to check a palette rather than to decorate one: a theme that cannot
 * carry its own body text is a bug, not a matter of taste.
 *
 * @param first - One colour.
 * @param second - The other.
 * @returns The ratio, between 1 and 21.
 */
export function contrast(first: string, second: string): number {
  const a = luminance(first)
  const b = luminance(second)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Picks whichever of two colours reads better on a background.
 *
 * @param background - Colour being placed on.
 * @param first - First candidate.
 * @param second - Second candidate.
 * @returns The candidate with more contrast.
 */
export function readableOn(background: string, first: string, second: string): string {
  return contrast(background, first) >= contrast(background, second) ? first : second
}
