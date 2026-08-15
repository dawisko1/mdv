import '@xmled/ui/styles.css'

/**
 * Global story settings.
 */
const preview = {
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    backgrounds: { disable: true },
  },
  globalTypes: {
    theme: {
      description: 'Colour scheme applied to the story',
      defaultValue: 'dark',
      toolbar: {
        title: 'Theme',
        items: ['light', 'dark'],
      },
    },
  },
}

export default preview
