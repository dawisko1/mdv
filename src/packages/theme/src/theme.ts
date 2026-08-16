import type { ColorRole } from './roles'

/**
 * How light or dark a theme reads.
 */
export type Scheme = 'light' | 'dark'

/**
 * The five colours a palette states, plus how they are meant to feel.
 */
export interface Foundations {
  /** Depth and permanence. */
  readonly anchor: string
  /** Neutral structure. */
  readonly scaffold: string
  /** Aliveness and action. */
  readonly vitality: string
  /** Calm and reassurance. */
  readonly serenity: string
  /** The quiet ground prose is read against. */
  readonly clarity: string
}

/**
 * Everything about a theme that is not a colour.
 *
 * A theme owns the whole design space, not the palette: two themes may share
 * every colour and still feel nothing alike because one breathes and the other
 * is dense. Leaving these in a stylesheet would mean a theme could change what
 * the product looks like but not how it *feels*.
 */
export interface Metrics {
  /** Step the spacing scale is built from, in pixels. */
  readonly spacing: number
  /** Corner rounding of the smallest surfaces, in pixels. */
  readonly radius: number
  /** How quickly things respond, in milliseconds. */
  readonly motion: number
  /** How far a raised surface appears to sit above the ground, in pixels. */
  readonly elevation: number
  /** Thickness of a separating line, in pixels. */
  readonly hairline: number
}

/**
 * How a theme reads.
 */
export interface Typography {
  /** Family used for the interface. */
  readonly ui: string
  /** Family used for markup and code. */
  readonly mono: string
  /** Size of body text, in pixels. Everything else is a ratio of it. */
  readonly base: number
  /** Ratio between one size and the next. */
  readonly scale: number
  /** Line height of body text, as a multiple of its size. */
  readonly leading: number
}

/**
 * A named design, and what it is trying to evoke.
 *
 * One theme covers both schemes. A palette that reads well in the dark is the
 * same palette in daylight — the same five colours, used the other way up —
 * so offering "Forest Adventure" twice would be offering one choice as two.
 */
export interface Theme {
  /** Stable identifier, stored in a preference. */
  readonly id: string
  /** Name shown to the user. */
  readonly name: string
  /** One sentence on the mood, shown beside the name when choosing. */
  readonly description: string
  /** The five colours everything else is derived from. */
  readonly foundations: Foundations
  /** Roles this theme states itself when read light. */
  readonly light?: Partial<Record<ColorRole, string>>
  /** Roles this theme states itself when read dark. */
  readonly dark?: Partial<Record<ColorRole, string>>
  /** Spacing, rounding, motion; the defaults when absent. */
  readonly metrics?: Partial<Metrics>
  /** Type families and scale; the defaults when absent. */
  readonly typography?: Partial<Typography>
}

/**
 * A theme resolved for one scheme, with every value worked out.
 */
export interface ResolvedTheme {
  /** Theme this came from. */
  readonly id: string
  /** Name shown to the user. */
  readonly name: string
  /** Which way up it is being read. */
  readonly scheme: Scheme
  /** Every colour role. */
  readonly colors: Readonly<Record<ColorRole, string>>
  /** Every metric. */
  readonly metrics: Metrics
  /** Every typographic value. */
  readonly typography: Typography
}

/** Metrics a theme gets unless it says otherwise. */
export const defaultMetrics: Metrics = {
  spacing: 4,
  radius: 4,
  motion: 120,
  elevation: 16,
  hairline: 1,
}

/** Typography a theme gets unless it says otherwise. */
export const defaultTypography: Typography = {
  ui: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
  mono: "'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace",
  base: 13,
  scale: 1.15,
  leading: 1.55,
}
