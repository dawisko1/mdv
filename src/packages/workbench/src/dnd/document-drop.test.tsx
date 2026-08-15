import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { WorkspaceCapabilities, WorkspaceTokens, tabsOf, panelsOf } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import { Workbench } from '@xmled/workbench'
import { DOCUMENT_MEDIA_TYPE } from '@xmled/workbench'

/** A `DataTransfer` good enough for the handlers under test. */
function fakeTransfer(): DataTransfer {
  const entries = new Map<string, string>()
  return {
    get types(): string[] {
      return [...entries.keys()]
    },
    setData: (format: string, value: string) => entries.set(format, value),
    getData: (format: string) => entries.get(format) ?? '',
    dropEffect: 'none',
    effectAllowed: 'none',
  } as unknown as DataTransfer
}

async function renderWorkbench(): Promise<Container> {
  const runtime = createInMemoryRuntime()
  const container = await createApplicationContainer(runtime)
  await container.resolve(WorkspaceTokens.Facade).boot(runtime.workspaceRoot)
  render(
    <ContainerProvider container={container}>
      <Workbench />
    </ContainerProvider>,
  )
  await screen.findByText('guide.xml')
  return container
}

/** Reads the panel elements currently rendered. */
function panelElements(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-panel-id]')]
}

/** Gives a panel a rectangle, since jsdom measures everything as zero. */
function measure(panel: HTMLElement): void {
  panel.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300 }) as DOMRect
}

interface DragInit {
  readonly dataTransfer?: DataTransfer
  readonly clientX?: number
  readonly clientY?: number
}

/**
 * Dispatches a drag event carrying its payload and its coordinates.
 *
 * jsdom implements no `DragEvent`, so the fields the handlers read have to be
 * defined on the event explicitly — passing them to `fireEvent` alone drops
 * them silently, which makes a geometry assertion pass for the wrong reason.
 */
function dispatchDrag(
  type: 'dragStart' | 'dragOver' | 'dragLeave' | 'drop',
  element: HTMLElement,
  init: DragInit = {},
): void {
  const event = createEvent[type](element, {})
  for (const [key, value] of Object.entries(init)) {
    Object.defineProperty(event, key, { value, configurable: true })
  }
  fireEvent(element, event)
}

/** Drags a file from the tree onto a panel, releasing at a point. */
function dragFileOnto(fileName: string, panel: HTMLElement, at: { x: number; y: number }): void {
  const dataTransfer = fakeTransfer()
  dispatchDrag('dragStart', screen.getByText(fileName), { dataTransfer })
  dispatchDrag('dragOver', panel, { dataTransfer, clientX: at.x, clientY: at.y })
  dispatchDrag('drop', panel, { dataTransfer, clientX: at.x, clientY: at.y })
}

describe('dragging a document onto the workbench', () => {
  it('carries the path of the dragged file', async () => {
    await renderWorkbench()
    const dataTransfer = fakeTransfer()

    dispatchDrag('dragStart', screen.getByText('guide.xml'), { dataTransfer })

    expect(dataTransfer.types).toContain(DOCUMENT_MEDIA_TYPE)
    expect(dataTransfer.getData(DOCUMENT_MEDIA_TYPE)).toBe('/w/guide.xml')
  })

  it('opens the document in the panel it was dropped on', async () => {
    const container = await renderWorkbench()
    const [panel] = panelElements()
    measure(panel as HTMLElement)

    dragFileOnto('guide.xml', panel as HTMLElement, { x: 200, y: 150 })

    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1))
    expect(screen.getByRole('tab')).toHaveTextContent('guide')
    expect(panelsOf(container.resolve(WorkspaceTokens.Facade).state.layout)).toHaveLength(1)
  })

  it('splits the panel when dropped against an edge', async () => {
    const container = await renderWorkbench()
    const [panel] = panelElements()
    measure(panel as HTMLElement)

    dragFileOnto('guide.xml', panel as HTMLElement, { x: 6, y: 150 })

    await waitFor(() => expect(panelElements()).toHaveLength(2))
    const layout = container.resolve(WorkspaceTokens.Facade).state.layout
    expect(layout.kind).toBe('split')
    // Dropped against the left edge, so the document takes the left half.
    expect(panelsOf(layout).map((p) => p.tabs.map((tab) => tab.documentId))).toEqual([
      ['guide'],
      [],
    ])
  })

  it('previews where the drop would land while the pointer moves', async () => {
    await renderWorkbench()
    const [panel] = panelElements()
    measure(panel as HTMLElement)
    const dataTransfer = fakeTransfer()
    dispatchDrag('dragStart', screen.getByText('guide.xml'), { dataTransfer })

    dispatchDrag('dragOver', panel as HTMLElement, { dataTransfer, clientX: 200, clientY: 150 })
    expect(screen.getByTestId('drop-indicator')).toHaveAttribute('data-placement', 'panel')

    dispatchDrag('dragOver', panel as HTMLElement, { dataTransfer, clientX: 200, clientY: 294 })
    expect(screen.getByTestId('drop-indicator')).toHaveAttribute('data-placement', 'bottom')

    dispatchDrag('dragLeave', panel as HTMLElement)
    expect(screen.queryByTestId('drop-indicator')).not.toBeInTheDocument()
  })

  it('ignores a drag that did not start in the workbench', async () => {
    await renderWorkbench()
    const [panel] = panelElements()
    measure(panel as HTMLElement)
    const foreign = fakeTransfer()
    foreign.setData('text/uri-list', 'https://example.test')

    dispatchDrag('dragOver', panel as HTMLElement, {
      dataTransfer: foreign,
      clientX: 200,
      clientY: 150,
    })
    dispatchDrag('drop', panel as HTMLElement, {
      dataTransfer: foreign,
      clientX: 200,
      clientY: 150,
    })

    expect(screen.queryByTestId('drop-indicator')).not.toBeInTheDocument()
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
  })

  it('opens the same document a second time, sharing one buffer', async () => {
    const container = await renderWorkbench()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const [panel] = panelElements()
    measure(panel as HTMLElement)

    dragFileOnto('guide.xml', panel as HTMLElement, { x: 200, y: 150 })
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1))

    const [first] = panelElements()
    measure(first as HTMLElement)
    dragFileOnto('guide.xml', first as HTMLElement, { x: 394, y: 150 })

    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2))
    expect(tabsOf(workspace.state.layout).map((tab) => tab.documentId)).toEqual(['guide', 'guide'])
    expect(Object.keys(workspace.state.buffers)).toEqual(['guide'])
  })

  it('shows the saved text in every tab holding the document', async () => {
    const container = await renderWorkbench()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const placement = workspace.capability(WorkspaceCapabilities.Placement)
    await act(async () => {
      await workspace.openPath('/w/guide.xml')
      await placement.open({
        path: '/w/guide.xml',
        placement: { kind: 'edge', panelId: workspace.state.activePanelId, edge: 'right' },
      })
    })
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(2))

    await act(async () => {
      workspace.edit('guide', '<guide id="guide">edited in one tab</guide>')
      await workspace.save('guide')
    })

    const editors = await screen.findAllByTestId('editor-guide')
    expect(editors).toHaveLength(2)
    await waitFor(() => {
      for (const editor of editors) {
        expect(editor.textContent).toContain('edited in one tab')
      }
    })
  })
})
