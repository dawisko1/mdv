/**
 * Theme.
 *
 * Colours named for what they do rather than for what they are. A palette
 * states five foundations — depth, structure, aliveness, reassurance, clarity —
 * and every role a component can ask for is derived from them, so a new theme
 * is five colours and a sentence rather than a table of thirty.
 *
 * Applying a theme is an edge's job: this package decides what the colours
 * *mean*, and the host decides how a platform is painted (ADR 029).
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: `abstractions` exports this name as a type.
export { ThemeService } from './theme-service'
export * from './provider'
