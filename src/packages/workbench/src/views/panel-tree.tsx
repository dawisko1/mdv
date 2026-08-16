import type { ReactElement } from 'react'
import { WorkspaceTokens, isLeaf, type PanelNode } from '@xmled/workspace/abstractions'
import { SplitView } from '@xmled/ui'
import { useService } from '../container/container-context'
import { EditorPanel } from './editor-panel'

/**
 * Props of {@link PanelTree}.
 */
export interface PanelTreeProps {
  /** Layout node to render. */
  readonly node: PanelNode
}

/**
 * Renders the panel layout, recursing through the splits.
 *
 * @param props - Panel tree props.
 * @returns The rendered layout.
 */
export function PanelTree({ node }: PanelTreeProps): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)

  if (isLeaf(node)) {
    return <EditorPanel panel={node} />
  }

  return (
    <SplitView
      direction={node.direction}
      sizes={node.sizes}
      onResize={(sizes) => workspace.resizeSplit(node.id, sizes)}
    >
      {node.children.map((child) => (
        <PanelTree key={child.id} node={child} />
      ))}
    </SplitView>
  )
}
