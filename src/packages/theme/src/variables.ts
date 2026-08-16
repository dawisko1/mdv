import { channels } from './colour'
import type { ColorRole } from './roles'
import type { ResolvedTheme } from './theme'

/**
 * Custom property each role is published under, besides its own.
 *
 * Two names for the same value, on purpose. `--xm-role-*` is the vocabulary
 * new work uses and says what the value is for; `--xm-*` is what every
 * existing component already reads. Publishing both means a theme owns the
 * whole product today without a rewrite, and the old names can retire one
 * component at a time.
 */
const COLOR_ALIASES: Readonly<Record<ColorRole, readonly string[]>> = {
  ground: ['--xm-bg'],
  raised: ['--xm-bg-raised'],
  sunken: ['--xm-bg-sunken'],
  hover: ['--xm-bg-hover'],
  active: ['--xm-bg-active'],
  edge: ['--xm-border'],
  reading: ['--xm-text'],
  aside: ['--xm-text-muted'],
  focus: ['--xm-accent', '--xm-accent-strong'],
  onFocus: ['--xm-accent-contrast'],
  assurance: ['--xm-success'],
  caution: ['--xm-warning'],
  alarm: ['--xm-danger'],
  connection: [],
  absence: [],
}

/**
 * Turns a resolved theme into custom properties.
 *
 * Everything a component can read comes from here: colour, spacing, rounding,
 * type and motion. A stylesheet that hard-coded any of them would be a second
 * source of truth the theme could not reach, which is exactly the state this
 * replaced (ADR 029).
 *
 * @param theme - Theme to publish.
 * @returns Property names mapped to values, ready to set on an element.
 */
export function themeVariables(theme: ResolvedTheme): Readonly<Record<string, string>> {
  return {
    ...colorVariables(theme),
    ...metricVariables(theme),
    ...typeVariables(theme),
    '--xm-scheme': theme.scheme,
  }
}

/** Publishes every colour role, under its own name and its aliases. */
function colorVariables(theme: ResolvedTheme): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const [role, colour] of Object.entries(theme.colors)) {
    variables[`--xm-role-${kebab(role)}`] = colour
    // The channels are published too, so a component can build a translucent
    // shade of a role without knowing what colour the role turned out to be.
    variables[`--xm-role-${kebab(role)}-rgb`] = channels(colour)
    for (const alias of COLOR_ALIASES[role as ColorRole] ?? []) {
      variables[alias] = colour
    }
  }
  return variables
}

/** Publishes the spacing scale, rounding, motion and elevation. */
function metricVariables(theme: ResolvedTheme): Record<string, string> {
  const { spacing, radius, motion, elevation, hairline } = theme.metrics
  return {
    '--xm-size-1': `${spacing}px`,
    '--xm-size-2': `${spacing * 2}px`,
    '--xm-size-3': `${spacing * 3}px`,
    '--xm-size-4': `${spacing * 4}px`,
    '--xm-size-5': `${spacing * 6}px`,
    '--xm-size-6': `${spacing * 8}px`,
    '--xm-radius-sm': `${radius}px`,
    '--xm-radius-md': `${radius * 2}px`,
    '--xm-radius-lg': `${radius * 3}px`,
    '--xm-hairline': `${hairline}px`,
    '--xm-transition': `${motion}ms ease`,
    '--xm-motion': `${motion}ms`,
    // Elevation is one number a theme states and three shadows derived from
    // it, so a denser theme is denser everywhere rather than in the places
    // someone remembered to change.
    '--xm-shadow-md': `0 ${elevation / 4}px ${elevation}px rgb(0 0 0 / 22%)`,
    '--xm-shadow-lg': `0 ${elevation / 2}px ${elevation * 2}px rgb(0 0 0 / 30%)`,
    '--xm-shadow-overlay': `0 ${elevation}px ${elevation * 3}px rgb(0 0 0 / 45%)`,
    '--xm-overlay': 'rgb(0 0 0 / 45%)',
  }
}

/** Publishes the type families and the scale built from the base size. */
function typeVariables(theme: ResolvedTheme): Record<string, string> {
  const { ui, mono, base, scale, leading } = theme.typography
  const size = (steps: number): string => `${Math.round(base * scale ** steps * 10) / 10}px`
  return {
    '--xm-font-ui': ui,
    '--xm-font-mono': mono,
    '--xm-text-xs': size(-2),
    '--xm-text-sm': size(-1),
    '--xm-text-md': size(0),
    '--xm-text-lg': size(1),
    '--xm-text-xl': size(2),
    '--xm-leading': `${leading}`,
  }
}

/** `onFocus` becomes `on-focus`. */
function kebab(role: string): string {
  return role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}
