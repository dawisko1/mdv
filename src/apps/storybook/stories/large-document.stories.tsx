import type { ReactElement } from 'react'
import { LARGE_DOCUMENT_BYTES } from '@xmled/editor/abstractions'
import { sampleWorkspace } from '@xmled/fakes'
import { Workbench } from '@xmled/workbench'
import { StoryHost } from './support/story-host'

const HUGE_PATH = '/w/huge.xml'

/**
 * Builds a document past the threshold at which the editor stops holding it.
 *
 * Generated rather than checked in, for the obvious reason. The tail is
 * distinctive so that "the end of the file" is visibly the end of the file and
 * not another page of filler.
 *
 * @returns The document's text.
 */
function hugeDocument(): string {
  const line = '  <line n="0">text</line>\n'
  return `<root>\n${line.repeat(Math.ceil((LARGE_DOCUMENT_BYTES + 400_000) / line.length))}  <tail marker="the-very-end" />\n</root>\n`
}

/**
 * Built on first use, and once.
 *
 * Once, because the host reboots the container whenever the documents it was
 * handed change identity, and a fresh object per render would rebuild an
 * eight-megabyte workspace every time. On first use rather than at module scope,
 * because Storybook evaluates a story's `render` in its own scope — a module
 * constant read from inside one is not reliably there.
 *
 * @returns The workspace to open the story against.
 */
function documents(): Record<string, string> {
  built ??= { ...sampleWorkspace, [HUGE_PATH]: hugeDocument() }
  return built
}

let built: Record<string, string> | null = null

/**
 * The workbench holding a document it cannot fit in memory.
 *
 * Worth a story of its own because the windowed path is the one that breaks in
 * a browser and nowhere else: it is the code nearest the storage boundary, and
 * a Node built-in reached for there passes every test and fails on sight
 * (ADR 034).
 */
const meta = {
  title: 'Workbench/Large document',
  component: Workbench,
}

export default meta

/**
 * A document of roughly eight megabytes, opened a window at a time.
 *
 * The pager beneath the editor moves by whole windows; the scrollbar beside it
 * measures only the window, which is why the pager exists.
 */
export const Windowed = {
  render: (): ReactElement => (
    <StoryHost height={640} showGraph={false} documents={documents()} open={HUGE_PATH}>
      <Workbench />
    </StoryHost>
  ),
}
