import { useEffect } from 'react'
import { ThemeTokens, themeVariables } from '@xmled/theme/abstractions'
import { useService } from '../container/container-context'
import { useWorkspaceState } from './use-workspace-state'

/**
 * Paints the window with the theme that applies.
 *
 * The edge's half of theming: the package decides what a colour *means*, and
 * this decides that a browser expresses it as custom properties on the root
 * element. A host that paints another way — a phone, a terminal — resolves the
 * same theme and does something else with it (ADR 029).
 */
export function useTheme(): void {
  const themes = useService(ThemeTokens.Themes)
  const preference = useWorkspaceState().preferences.theme

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')

    const paint = (): void => {
      const resolved = themes.resolve(preference, media?.matches ?? true)
      const root = document.documentElement
      for (const [name, value] of Object.entries(themeVariables(resolved))) {
        root.style.setProperty(name, value)
      }
      // Kept in step so the stylesheet's own `[data-theme]` blocks and anything
      // reading `color-scheme` agree with the colours actually applied.
      root.dataset.theme = resolved.scheme
      root.style.colorScheme = resolved.scheme
    }

    paint()
    // Following the platform means following it as it changes, not once.
    media?.addEventListener?.('change', paint)
    return () => media?.removeEventListener?.('change', paint)
  }, [themes, preference])
}
