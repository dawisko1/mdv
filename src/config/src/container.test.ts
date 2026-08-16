import { createInMemoryRuntime } from '@xmled/fakes'
import { EditorTokens } from '@xmled/editor'
import { IndexerTokens } from '@xmled/indexer'
import { MemoryProfileSink, ObservabilityTokens } from '@xmled/observability'
import { StorageTokens } from '@xmled/storage'
import { WorkspaceTokens } from '@xmled/workspace'
import { createApplicationContainer, indexWorkspaceGraph } from './container'

const WORKSPACE = {
  '/w/guide.xml': '<guide><chapter title="Intro"><para>Read on.</para></chapter></guide>',
  '/w/orders.xml': '<orders><order ref="a"><line sku="x" /></order></orders>',
}

async function application(): Promise<{
  container: Awaited<ReturnType<typeof createApplicationContainer>>
  root: string
}> {
  const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
  const container = await createApplicationContainer(runtime)
  await indexWorkspaceGraph(container, runtime.workspaceRoot)
  return { container, root: runtime.workspaceRoot }
}

describe('completion over the whole workspace', () => {
  it('knows the vocabulary of documents that were never opened', async () => {
    const { container } = await application()

    const schema = container.resolve(EditorTokens.Schema).schemaFor('guide')

    expect(schema.elements).toEqual(expect.arrayContaining(['guide', 'orders', 'line']))
  })

  it('knows which elements live inside which', async () => {
    const { container } = await application()

    const schema = container.resolve(EditorTokens.Schema).schemaFor('guide')

    expect(schema.childrenOf('order')).toEqual(['line'])
    expect(schema.attributesOf('chapter')).toEqual(['title'])
    expect(schema.valuesOf('line', 'sku')).toEqual(['x'])
  })

  it('proposes an element from another document while editing this one', async () => {
    const { container } = await application()
    const editor = container.resolve(EditorTokens.Facade)

    const proposals = editor.complete({
      documentId: 'guide',
      source: '<guide><',
      offset: 8,
    })

    expect(proposals.map((item) => item.label)).toEqual(expect.arrayContaining(['order']))
  })

  it('learns a document that is edited and saved, without a rescan', async () => {
    const { container } = await application()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await workspace.boot('/w')
    const tab = await workspace.openPath('/w/guide.xml')

    workspace.edit(tab!.documentId, '<guide><appendix /></guide>')
    await workspace.save(tab!.documentId)

    const schema = container.resolve(EditorTokens.Schema).schemaFor('guide')
    expect(schema.elements).toContain('appendix')
  })

  it('forgets what a saved document no longer contains', async () => {
    const { container } = await application()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await workspace.boot('/w')
    const tab = await workspace.openPath('/w/orders.xml')

    workspace.edit(tab!.documentId, '<orders />')
    await workspace.save(tab!.documentId)

    const schema = container.resolve(EditorTokens.Schema).schemaFor('orders')
    expect(schema.childrenOf('order')).toEqual([])
  })

  it('collects a profile once PROFILER_ENABLE is on', async () => {
    process.env.PROFILER_ENABLE = 'true'
    try {
      const sink = new MemoryProfileSink()
      const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
      const container = await createApplicationContainer({ ...runtime, profileSink: sink })

      await container.resolve(StorageTokens.Facade).create({
        parentPath: '/w',
        name: 'fresh.xml',
        kind: 'file',
      })
      await container.resolve(ObservabilityTokens.Logger).flushProfile()

      expect(sink.collected.map((collected) => collected.operation)).toContain('storage.create')
    } finally {
      delete process.env.PROFILER_ENABLE
    }
  })

  it('collects nothing while the profiler is off', async () => {
    const sink = new MemoryProfileSink()
    const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
    const container = await createApplicationContainer({ ...runtime, profileSink: sink })

    await container.resolve(StorageTokens.Facade).create({
      parentPath: '/w',
      name: 'fresh.xml',
      kind: 'file',
    })
    await container.resolve(ObservabilityTokens.Logger).flushProfile()

    expect(sink.collected).toHaveLength(0)
  })

  it('reports what the index holds', async () => {
    const { container } = await application()

    const status = container.resolve(IndexerTokens.Facade).status()

    expect(status).toMatchObject({ resources: 2, scanning: false, failed: 0 })
    expect(status.terms).toBeGreaterThan(0)
  })
})
