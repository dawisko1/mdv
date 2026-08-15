import type { ReactElement } from 'react'
import { FileExplorer } from '@xmled/workbench'
import { StoryHost } from './support/story-host'

/**
 * Left sidebar listing the workspace.
 */
const meta = {
  title: 'Workbench/File explorer',
  component: FileExplorer,
}

export default meta

/**
 * A workspace with a nested folder.
 */
export const Populated = {
  render: (): ReactElement => (
    <StoryHost height={420}>
      <FileExplorer />
    </StoryHost>
  ),
}
