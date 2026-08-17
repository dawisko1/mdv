import { forEachDiagnostic } from '@codemirror/lint'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { cleanup, render, waitFor } from '@testing-library/react'
import { useRef, type ReactElement } from 'react'
import { createApplicationContainer, indexWorkspaceGraph } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { EventTokens, Events } from '@xmled/events'
import { StorageTokens } from '@xmled/storage'
import { WorkspaceTokens } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import { EditorTokens } from '@xmled/editor'
import { defaultPreferences } from '@xmled/workspace'
import { buildEditorExtensions } from './extensions'
import { useRelintOnWorkspaceChange } from '../hooks/use-relint'

const REFERRING = '<guide>\n  <reference to="api#intro" />\n</guide>'

/**
 * Mounts a real editor over a real container.
 *
 * Deliberately unmocked: the previous test for this replaced `forceLinting`,
 * which is the very call that turned out to do nothing, so it passed while the
 * squiggle survived in the product.
 */
function Host({ container }: { readonly container: Container }): ReactElement {
  const view = useRef<EditorView | null>(null)
  useRelintOnWorkspaceChange(view)
  return (
    <div
      ref={(host) => {
        if (host && !view.current) {
          view.current = new EditorView({
            parent: host,
            state: EditorState.create({
              doc: REFERRING,
              extensions: buildEditorExtensions({
                editor: container.resolve(EditorTokens.Facade),
                documentId: 'guide',
                content: REFERRING,
                preferences: { ...defaultPreferences, languageCheck: false },
                onChange: () => undefined,
                onCaret: () => undefined,
              }),
            }),
          })
          mounted = view.current
        }
      }}
    />
  )
}

let mounted: EditorView | null = null

/** Diagnostic codes the editor is currently showing. */
function shown(): string[] {
  const found: string[] = []
  if (mounted) {
    forEachDiagnostic(mounted.state, (diagnostic) => {
      found.push(diagnostic.source ?? '')
    })
  }
  return found
}

async function open(): Promise<Container> {
  const container = await createApplicationContainer(
    createInMemoryRuntime({ documents: { '/w/guide.xml': REFERRING }, workspaceRoot: '/w' }),
  )
  await container.resolve(WorkspaceTokens.Facade).boot('/w')
  await indexWorkspaceGraph(container, '/w')
  render(
    <ContainerProvider container={container}>
      <Host container={container} />
    </ContainerProvider>,
  )
  await waitFor(() => expect(shown()).toContain('link'))
  return container
}

afterEach(() => {
  mounted?.destroy()
  mounted = null
})

describe('a reference that stops being broken', () => {
  it('clears the squiggle once the target gains the anchor', async () => {
    const container = await open()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await container
      .resolve(StorageTokens.Facade)
      .create({ parentPath: '/w', name: 'api.xml', kind: 'file', contents: '<api />' })

    // Still broken: the document exists but the anchor does not.
    await waitFor(() => expect(shown()).toContain('link'))

    const tab = await workspace.openPath('/w/api.xml')
    workspace.edit(tab!.documentId, '<api><section id="intro" /></api>')
    await workspace.save(tab!.documentId)

    // The document in the editor never changed, so the linter had no reason of
    // its own to look again — which is exactly what kept the warning on screen.
    await waitFor(() => expect(shown()).not.toContain('link'))
  })

  it('keeps the squiggle while the anchor is still missing', async () => {
    const container = await open()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await container
      .resolve(StorageTokens.Facade)
      .create({ parentPath: '/w', name: 'api.xml', kind: 'file', contents: '<api />' })

    const tab = await workspace.openPath('/w/api.xml')
    workspace.edit(tab!.documentId, '<api><section id="other" /></api>')
    await workspace.save(tab!.documentId)

    await waitFor(() => expect(shown()).toContain('link'))
  })
})

describe('what a closed tab leaves behind', () => {
  it('stops listening once the editor goes away', async () => {
    const container = await open()
    const bus = container.resolve(EventTokens.Bus)
    const listening = bus.subscriberCount(Events.ReferencesIndexed)

    cleanup()

    // A long session opens many documents; each must take its subscription
    // with it or the bus accumulates a re-lint per document ever opened.
    expect(bus.subscriberCount(Events.ReferencesIndexed)).toBe(listening - 1)
  })
})
