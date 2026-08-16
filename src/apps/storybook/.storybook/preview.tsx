import '@xmled/ui/styles.css'
import { useEffect, type ReactElement, type ReactNode } from 'react'
import { ThemeService, themeVariables, themes } from '@xmled/theme'

const service = new ThemeService()

/**
 * Choices the toolbar offers, one per theme and reading.
 *
 * Built from the catalogue rather than written out, so a new palette appears
 * here the moment it ships.
 */
const choices = themes.flatMap((theme) =>
  (['dark', 'light'] as const).map((scheme) => ({
    value: `${theme.id}:${scheme}`,
    title: `${theme.name} — ${scheme}`,
  })),
)

/**
 * Paints the document with the chosen theme, then renders the story.
 *
 * Storybook's toolbar used to set a global nothing read: no decorator, no
 * variables, no `data-theme`. Every story showed whatever the stylesheet's
 * defaults happened to be, which is why switching did nothing. Applying the
 * theme the same way the app does also makes a story a fair test of it.
 *
 * @param props - Chosen theme and the story to render.
 * @returns The story, painted.
 */
function ThemedStory({ theme, children }: { theme: string; children: ReactNode }): ReactElement {
  const resolved = service.resolve(theme, true)

  useEffect(() => {
    const root = document.documentElement
    for (const [name, value] of Object.entries(themeVariables(resolved))) {
      root.style.setProperty(name, value)
    }
    root.style.colorScheme = resolved.scheme
  }, [resolved])

  return <>{children}</>
}

/**
 * Global story settings.
 */
const preview = {
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    backgrounds: { disable: true },
  },
  decorators: [
    (Story: () => ReactElement, context: { globals: { theme?: string } }): ReactElement => (
      <ThemedStory theme={context.globals.theme ?? 'system'}>
        <Story />
      </ThemedStory>
    ),
  ],
  globalTypes: {
    theme: {
      description: 'Theme and reading applied to the story',
      defaultValue: `${themes[0]?.id ?? 'forest-adventure'}:dark`,
      toolbar: { title: 'Theme', items: choices },
    },
  },
}

export default preview
