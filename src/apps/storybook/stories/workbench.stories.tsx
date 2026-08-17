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
 * The workbench, in whichever theme the toolbar is set to.
 *
 * There used to be a story per reading. Neither honoured the theme it named —
 * they wrote a bare `dark` or `light` where a theme identifier belongs, so both
 * fell back to the same palette — and the toolbar now covers every theme and
 * reading in the catalogue, which two fixed stories never could.
 */
export const Default = {
  render: (): ReactElement => (
    <StoryHost height={720}>
      <Workbench />
    </StoryHost>
  ),
}
