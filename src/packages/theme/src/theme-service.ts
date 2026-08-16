import { contrast } from './colour'
import { defaultTheme, themes as shipped } from './catalogue'
import { resolveTheme } from './resolve'
import type { ResolvedTheme, Theme } from './theme'

/** Contrast body text must reach against the surface it sits on. */
const READABLE = 4.5

/**
 * What the user asked for, which is not always a theme.
 *
 * `system` is a request to follow the platform, and only an edge knows what
 * the platform currently says — which is why resolving it takes an argument
 * rather than reading a media query in here.
 */
export type ThemePreference = string | 'system'

/**
 * The themes the product offers, and which one applies.
 *
 * Deliberately small: it lists, it resolves, it checks. Applying a theme is an
 * edge's job, because a browser sets custom properties and a phone will not.
 */
export class ThemeService {
  private readonly available: readonly Theme[]

  /**
   * Creates the service.
   *
   * @param available - Themes on offer, the shipped set by default.
   */
  public constructor(available: readonly Theme[] = shipped) {
    this.available = available.length > 0 ? available : shipped
  }

  /**
   * Lists what the user may choose.
   *
   * This is what a settings screen renders, which is why it carries the name
   * and the description rather than only an identifier.
   *
   * @returns Every theme on offer.
   */
  public catalogue(): readonly Theme[] {
    return this.available
  }

  /**
   * Works out which theme applies.
   *
   * @param preference - Identifier the user chose, or `system`.
   * @param prefersDark - What the platform currently says, when it says
   * anything.
   * @returns The theme, with every role resolved.
   */
  public resolve(preference: ThemePreference = 'system', prefersDark = true): ResolvedTheme {
    const scheme = prefersDark ? 'dark' : 'light'
    const chosen =
      preference === 'system'
        ? undefined
        : this.available.find((theme) => theme.id === themeIdOf(preference))
    // A preference may name a scheme as well as a theme — `forest-adventure`
    // follows the platform, `forest-adventure:light` does not — so a user can
    // pin one reading without giving up the theme.
    return resolveTheme(chosen ?? this.available[0] ?? defaultTheme, schemeOf(preference) ?? scheme)
  }

  /**
   * Reports whether a theme can carry the text placed on it.
   *
   * A palette that fails this is a defect rather than a preference, and it is
   * cheaper to find here than in a screenshot.
   *
   * @param theme - Theme to check.
   * @returns The roles whose contrast falls short, empty when it is sound.
   */
  public illegible(theme: Theme): readonly string[] {
    // Both ways up: a palette that reads beautifully in the dark and fails in
    // daylight is still a broken palette, and it is the reading nobody checks.
    return (['dark', 'light'] as const).flatMap((scheme) => {
      const { colors } = resolveTheme(theme, scheme)
      const checks: readonly [string, string, string][] = [
        ['reading on ground', colors.reading, colors.ground],
        ['reading on raised', colors.reading, colors.raised],
        ['aside on ground', colors.aside, colors.ground],
        ['onFocus on focus', colors.onFocus, colors.focus],
      ]
      return checks
        .filter(([, text, background]) => contrast(text, background) < READABLE)
        .map(([name]) => `${scheme}: ${name}`)
    })
  }
}

/** Reads the theme half of a preference. */
function themeIdOf(preference: string): string {
  return preference.split(':')[0] ?? preference
}

/** Reads the scheme half of a preference, when it pins one. */
function schemeOf(preference: string): 'light' | 'dark' | undefined {
  const stated = preference.split(':')[1]
  return stated === 'light' || stated === 'dark' ? stated : undefined
}
