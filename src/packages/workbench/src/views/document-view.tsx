import { useState, type ReactElement } from 'react'
import { SegmentedControl, SplitView, type SegmentedOption } from '@mdv/ui'
import { WorkspaceTokens, type TabState } from '@mdv/workspace/abstractions'
import { useService } from '../container/container-context'
import { EditorSurface } from './editor-surface'
import { PreviewView } from './preview-view'
import styles from './document-view.module.css'

/** The ways a document can be shown, in the order the selector offers them. */
export type DocumentMode = 'editor' | 'split' | 'preview'

const MODES: readonly SegmentedOption<DocumentMode>[] = [
  { value: 'editor', label: 'Raw', hint: 'Source only (Ctrl+1)' },
  { value: 'split', label: 'Split', hint: 'Source and preview side by side (Ctrl+2)' },
  { value: 'preview', label: 'View', hint: 'Preview only (Ctrl+3)' },
]

/** Where the divider of a fresh split sits. */
const EVEN: readonly number[] = [0.5, 0.5]

/**
 * Props of {@link DocumentView}.
 */
export interface DocumentViewProps {
  /** Tab whose document is shown. */
  readonly tab: TabState
  /** How to show it. */
  readonly mode: DocumentMode
}

/**
 * A document as source, as preview, or both side by side, with the selector
 * that switches between them sitting in its corner.
 *
 * In the split the preview follows the source: it keeps the section the editor
 * has scrolled to at its top, so both halves show the same part of the text.
 *
 * @param props - View props.
 * @returns The rendered document.
 */
export function DocumentView({ tab, mode }: DocumentViewProps): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const [top, setTop] = useState(0)
  const [sizes, setSizes] = useState<readonly number[]>(EVEN)

  return (
    <div className={styles.document}>
      {mode === 'split' ? (
        <SplitView direction="row" sizes={sizes} onResize={setSizes}>
          {[
            <EditorSurface key="source" tab={tab} onScroll={setTop} />,
            <PreviewView key="preview" tab={tab} follow={top} />,
          ]}
        </SplitView>
      ) : mode === 'preview' ? (
        <PreviewView tab={tab} />
      ) : (
        <EditorSurface tab={tab} />
      )}
      <SegmentedControl
        className={styles.modes}
        label="Show the document as"
        options={MODES}
        value={mode}
        onChange={(next) => workspace.setTabMode(tab.id, next)}
      />
    </div>
  )
}
