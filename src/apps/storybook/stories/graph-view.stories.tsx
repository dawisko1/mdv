import type { ReactElement } from 'react'
import { GraphView } from '@xmled/workbench'
import { StoryHost } from './support/story-host'

/**
 * Document graph built from `<reference to="doc#anchor" />` elements.
 */
const meta = {
  title: 'Workbench/Graph view',
  component: GraphView,
  parameters: {
    docs: {
      description: {
        component:
          'Nodes are documents, edges are references. A dashed red edge is a ' +
          'reference whose target does not exist.',
      },
    },
  },
}

export default meta

/**
 * Two linked documents, one of the links broken.
 */
export const WithBrokenLink = {
  render: (): ReactElement => (
    <StoryHost height={420}>
      <GraphView />
    </StoryHost>
  ),
}
