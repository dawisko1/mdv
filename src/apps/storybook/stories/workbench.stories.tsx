import type { ReactElement } from 'react'
import { Workbench } from '@xmled/workbench'
import { StoryHost } from './support/story-host'

/**
 * The whole product, running on in-memory bindings.
 */
const meta = {
  title: 'Workbench/Full workbench',
  component: Workbench,
  parameters: {
    docs: {
      description: {
        component:
          'The complete workbench: file tree, tabs, split panels, editor, graph, ' +
          'status bar and command palette. Press Ctrl+P inside the frame.',
      },
    },
  },
}

export default meta

/**
 * Dark theme, the default of the product.
 */
export const Dark = {
  render: (): ReactElement => (
    <StoryHost theme="dark" height={720}>
      <Workbench />
    </StoryHost>
  ),
}

/**
 * Light theme.
 */
export const Light = {
  render: (): ReactElement => (
    <StoryHost theme="light" height={720}>
      <Workbench />
    </StoryHost>
  ),
}
