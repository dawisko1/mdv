/**
 * Stable surface of the theme package.
 *
 * Roles, palettes, the colour maths, and the token to resolve the service by.
 * The service appears as a **type**: the container owns one (ADR 023).
 *
 * @packageDocumentation
 */
export * from './roles'
export * from './theme'
export * from './colour'
export * from './resolve'
export * from './variables'
export * from './catalogue'
export * from './tokens'

export type { ThemeService, ThemePreference } from './theme-service'
