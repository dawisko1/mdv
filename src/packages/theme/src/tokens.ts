import { token } from '@xmled/ioc'
import type { ThemeService } from './theme-service'

/**
 * Abstractions the theme package publishes to the container.
 */
export const ThemeTokens = {
  /** Lists the themes on offer and resolves the one that applies. */
  Themes: token<ThemeService>('theme.service'),
} as const
