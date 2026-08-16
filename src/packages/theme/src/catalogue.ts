import type { Theme } from './theme'

/**
 * Forest Adventure.
 *
 * Pine green, bright teal and icy white: the serenity and the thrill of a
 * forest journey. Onyx grounds it, graphite holds it apart, verdigris is where
 * the eye goes, pearl aqua says it worked, and snow is what you read.
 *
 * One theme, both schemes. Read dark, onyx is the ground and snow is the text;
 * read light, they swap, and the palette keeps its character in daylight
 * instead of becoming a different theme wearing the same name.
 */
export const forestAdventure: Theme = {
  id: 'forest-adventure',
  name: 'Forest Adventure',
  description: 'Pine green, bright teal and icy white — the calm and thrill of a forest journey.',
  foundations: {
    anchor: '#131515',
    scaffold: '#2B2C28',
    vitality: '#339989',
    serenity: '#7DE2D1',
    clarity: '#FFFAFB',
  },
  light: {
    // Verdigris on snow is legible but thin for small text; deepening it keeps
    // the hue and buys the contrast body copy needs.
    focus: '#217A6C',
  },
}

/**
 * Every theme the product ships with.
 *
 * A list rather than a map, because the order is what a settings screen shows
 * (ADR 026's groundwork for preferences).
 */
export const themes: readonly Theme[] = [forestAdventure]

/** Theme used when nothing has been chosen. */
export const defaultTheme = forestAdventure
