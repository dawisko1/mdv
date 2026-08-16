import { mix, readableOn } from './colour'
import type { ColorRole } from './roles'
import {
  defaultMetrics,
  defaultTypography,
  type ResolvedTheme,
  type Scheme,
  type Theme,
} from './theme'

/**
 * Works a theme out for one scheme.
 *
 * The dark reading and the light reading come from the same five foundations,
 * used the other way up: what is deepest becomes the ground in the dark and
 * the ink in daylight. Deriving both rather than storing both is what keeps a
 * palette one choice instead of two, and stops the pair drifting apart.
 *
 * @param theme - Palette to resolve.
 * @param scheme - Which way up to read it.
 * @returns The theme with every colour, metric and type value filled in.
 */
export function resolveTheme(theme: Theme, scheme: Scheme = 'dark'): ResolvedTheme {
  const { anchor, scaffold, vitality, serenity, clarity } = theme.foundations
  const dark = scheme === 'dark'
  const stated = (dark ? theme.dark : theme.light) ?? {}

  const ground = dark ? anchor : clarity
  const far = dark ? clarity : anchor
  const step = (amount: number): string => mix(ground, far, amount)

  // Resolved before the roles that depend on it. An override applied only at
  // the end would leave `onFocus` paired with the colour the theme replaced,
  // which is how a palette ends up shipping unreadable text on its own button.
  const focus = stated.focus ?? vitality

  const derived: Record<ColorRole, string> = {
    ground,
    raised: step(0.06),
    sunken: dark ? mix(anchor, '#000000', 0.35) : step(0.04),
    hover: step(0.1),
    active: step(0.16),
    edge: dark ? mix(scaffold, clarity, 0.12) : mix(scaffold, clarity, 0.78),
    reading: step(0.92),
    // Far enough from the ground to clear 4.5:1 in *both* readings. At 0.55
    // the light scheme managed 4.03, which is the kind of "muted" that quietly
    // fails an accessibility audit while looking fine to whoever chose it.
    aside: step(0.6),
    focus,
    onFocus: readableOn(focus, clarity, anchor),
    assurance: dark ? serenity : mix(serenity, anchor, 0.35),
    // Caution and alarm are the two the palette does not supply, because a
    // warning that blends into the theme has stopped warning. They are pulled
    // towards amber and red far enough to read as themselves, then tinted back
    // so they still belong here.
    caution: mix(dark ? '#e0b155' : '#8a6212', scaffold, 0.15),
    alarm: mix(dark ? '#ef6a6a' : '#b02b26', scaffold, 0.12),
    // A relationship is structure, not decoration, so it leans on the
    // scaffold — but far enough from the ground to actually be seen, which is
    // where the old graph went wrong.
    connection: dark ? mix(scaffold, clarity, 0.42) : mix(scaffold, anchor, 0.45),
    // Something not there yet: present, quiet, unmistakably unfinished.
    absence: step(0.3),
  }

  return {
    id: theme.id,
    name: theme.name,
    scheme,
    colors: { ...derived, ...stated },
    metrics: { ...defaultMetrics, ...theme.metrics },
    typography: { ...defaultTypography, ...theme.typography },
  }
}
