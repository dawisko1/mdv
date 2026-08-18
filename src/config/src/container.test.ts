import { waitFor } from '@testing-library/dom'
import { createInMemoryRuntime } from '@xmled/fakes'
import { AgentTokens } from '@xmled/agent'
import { EditorTokens, LARGE_DOCUMENT_BYTES } from '@xmled/editor'
import { Events, EventTokens } from '@xmled/events'
import { IndexerTokens } from '@xmled/indexer'
import { LinkTokens } from '@xmled/link-viewer'
import { MemoryProfileSink, ObservabilityTokens } from '@xmled/observability'
import { StorageTokens } from '@xmled/storage'
import { TaskTokens } from '@xmled/tasks'
import { WorkspaceTokens } from '@xmled/workspace'
import { createApplicationContainer, indexWorkspaceGraph } from './container'

// Several cases here walk eight megabytes end to end. That is the point of
// them, and under coverage instrumentation it outruns the default budget.
jest.setTimeout(30_000)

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

  /*
   * The report: turning the profiler on created a file nowhere. Spans were
   * collected into the default in-memory sink and dropped, and `PROFILER_FILE`
   * named a path nothing ever wrote to.
   */
  it('writes the profile to the file PROFILER_FILE names', async () => {
    process.env.PROFILER_ENABLE = 'true'
    process.env.PROFILER_FILE = '/w/profile.trace.json'
    try {
      const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
      const container = await createApplicationContainer(runtime)

      await container.resolve(StorageTokens.Facade).create({
        parentPath: '/w',
        name: 'fresh.xml',
        kind: 'file',
      })
      await container.resolve(ObservabilityTokens.Logger).flushProfile()

      const written = await container.resolve(StorageTokens.Driver).read('/w/profile.trace.json')
      // Trace Event JSON in its array form, which `chrome://tracing` and
      // Perfetto open directly.
      const events = JSON.parse(written) as readonly { readonly name: string }[]
      expect(events.map((event) => event.name)).toContain('storage.create')
    } finally {
      delete process.env.PROFILER_ENABLE
      delete process.env.PROFILER_FILE
    }
  })

  it('writes what it measured without waiting for the buffer to fill', async () => {
    process.env.PROFILER_ENABLE = 'true'
    process.env.PROFILER_FILE = '/w/profile.trace.json'
    try {
      const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
      const container = await createApplicationContainer(runtime)
      await container.resolve(StorageTokens.Facade).create({
        parentPath: '/w',
        name: 'fresh.xml',
        kind: 'file',
      })

      // No explicit flush. A run that produces fewer spans than the buffer holds
      // is every short run, and used to end with everything still in memory.
      await until(async () =>
        (await container.resolve(StorageTokens.Driver).exists('/w/profile.trace.json'))
          ? true
          : null,
      )
    } finally {
      delete process.env.PROFILER_ENABLE
      delete process.env.PROFILER_FILE
    }
  }, 15_000)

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

describe('moving a document other documents point at', () => {
  /*
   * The report: moving a file breaks links. A reference names a document by an
   * identifier derived from its path, so a rename silently invalidated every
   * link into it (ADR 037).
   */
  it('repoints the references, so no link breaks', async () => {
    const runtime = createInMemoryRuntime({
      documents: {
        '/w/guide.xml': '<guide><chapter id="intro" /></guide>',
        '/w/index.xml': '<index><reference to="guide#intro" /></index>',
      },
      workspaceRoot: '/w',
    })
    const container = await createApplicationContainer(runtime)
    await indexWorkspaceGraph(container, '/w')

    await container
      .resolve(StorageTokens.Facade)
      .rename({ path: '/w/guide.xml', name: 'manual.xml' }, 'file')

    await until(async () => {
      const text = await container.resolve(StorageTokens.Driver).read('/w/index.xml')
      return text.includes('to="manual#intro"') ? text : null
    })
    // The graph is the proof that matters: a reference that still resolves.
    await until(async () =>
      container
        .resolve(LinkTokens.Facade)
        .graph()
        .nodes.some((node) => node.missing)
        ? null
        : true,
    )
  })
})

describe('opening a second workspace', () => {
  /*
   * The regression: opening a folder changed the file tree and nothing else.
   * The graph and the vocabulary kept describing the folder opened before it,
   * so the two workspaces were drawn as one and neither could be seen alone.
   */
  async function twoWorkspaces(): Promise<Awaited<ReturnType<typeof createApplicationContainer>>> {
    const runtime = createInMemoryRuntime({
      documents: {
        '/w/guide.xml': '<guide><chapter /></guide>',
        '/w/orders.xml': '<orders />',
        '/other/manual.xml': '<manual><appendix /></manual>',
      },
      workspaceRoot: '/w',
    })
    const container = await createApplicationContainer(runtime)
    await indexWorkspaceGraph(container, '/w')
    return container
  }

  /**
   * Opens a folder and waits until every index describes it.
   *
   * A publisher never waits for its subscribers, so the folder is chosen well
   * before the graph and the vocabulary have caught up; the announcement that
   * they have is the only honest thing to wait on.
   */
  async function openAndSettle(
    container: Awaited<ReturnType<typeof createApplicationContainer>>,
    path: string,
  ): Promise<void> {
    const events = container.resolve(EventTokens.Bus)
    const indexed = new Promise<void>((resolve) => {
      const stop = events.subscribe(Events.WorkspaceIndexed, () => {
        stop()
        resolve()
      })
    })
    await container.resolve(StorageTokens.Facade).openFolder({ path })
    await indexed
  }

  it('drops the first workspace from the graph', async () => {
    const container = await twoWorkspaces()

    await openAndSettle(container, '/other')

    const indexed = container.resolve(LinkTokens.Facade).documentsIndexed()
    expect(indexed.map((document) => document.path)).toEqual(['/other/manual.xml'])
  })

  it('indexes the newly opened workspace', async () => {
    const container = await twoWorkspaces()

    await openAndSettle(container, '/other')

    // The corpus root was captured when the container was built, so a rescan
    // used to walk the folder that was open at start-up whatever happened next.
    expect(container.resolve(IndexerTokens.Facade).status().resources).toBe(1)
  })

  it('forgets the first workspace vocabulary', async () => {
    const container = await twoWorkspaces()

    await openAndSettle(container, '/other')

    const elements = container.resolve(EditorTokens.Schema).schemaFor('manual').elements
    expect(elements).toContain('appendix')
    expect(elements).not.toContain('guide')
  })

  it('resolves a document of the new workspace by identifier', async () => {
    const container = await twoWorkspaces()

    await openAndSettle(container, '/other')

    // An identifier is relative to the root, so resolving one to a path only
    // works if the repository is looking at the folder that is actually open.
    const found = await container.resolve(EditorTokens.Documents).findById('manual')
    expect(found?.path).toBe('/other/manual.xml')
  })
})

describe('what the assembled application offers', () => {
  it('collects the capabilities every installed domain registered', async () => {
    const { container } = await application()

    const offered = container.capabilities().map((capability) => capability.id)

    // Nothing enumerates these centrally: each domain declares its own during
    // registration, so this list is a consequence of what was installed.
    expect(offered).toEqual(
      expect.arrayContaining([
        'storage.read',
        'storage.create',
        'editor.diagnose',
        'search.text',
        'search.files',
      ]),
    )
  })

  it('announces that it is booted, with what it can do', async () => {
    const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
    const container = await createApplicationContainer(runtime)
    const heard: { providers: readonly string[]; capabilities: readonly string[] }[] = []
    container.resolve(EventTokens.Bus).subscribe(Events.ApplicationBooted, (event) => {
      heard.push(event)
    })

    // The bus is built from the container, so the container cannot announce its
    // own assembly on it; the bridge republishes it once everything is present.
    container.announce({ kind: 'booted', providers: ['demo'] })

    expect(heard[0]?.capabilities).toEqual(expect.arrayContaining(['storage.read']))
  })

  it('gives the agent exactly what the container offers', async () => {
    const { container } = await application()

    const skills = container
      .resolve(AgentTokens.Facade)
      .skillsFor({ autonomy: 'read-write', maxRounds: 2 })

    expect(skills.map((skill) => skill.id)).toEqual(
      [...container.capabilities()].map((capability) => capability.id).sort(),
    )
  })

  it('withholds the writing intents from a reading agent', async () => {
    const { container } = await application()

    const skills = container
      .resolve(AgentTokens.Facade)
      .skillsFor({ autonomy: 'read-only', maxRounds: 2 })

    expect(skills.map((skill) => skill.id)).toContain('storage.read')
    expect(skills.map((skill) => skill.id)).not.toContain('storage.create')
  })

  it('reports no agent when the host bound no model', async () => {
    const { container } = await application()

    // An application without a model configured is a normal application.
    expect(await container.resolve(AgentTokens.Facade).available()).toBe(false)
  })
})

/**
 * Waits for an answer that arrives later, and returns it.
 *
 * Counting the lines of a large document happens behind the reader rather than
 * in front of them, so the assertions about it have to wait for the answer the
 * same way the gutter does (ADR 036).
 *
 * @param ask - Produces the answer, or `null` while it is not yet known.
 * @returns The answer, once there is one.
 */
async function until<T>(ask: () => Promise<T | null>): Promise<T> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const answer = await ask()
    if (answer !== null) {
      return answer
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error('the answer never arrived')
}

describe('working on a document too large to hold', () => {
  /** A document comfortably past the threshold, in numbered lines. */
  /**
   * A document comfortably past the threshold, with a distinctive tail.
   *
   * Filler alone would make "the end of the file is still there" true even when
   * the file has been replaced by the window, because every line of filler is
   * identical to every other — a test that cannot fail.
   */
  const HUGE = `<root>\n${'<line n="0">text</line>\n'.repeat(
    Math.ceil((LARGE_DOCUMENT_BYTES + 400_000) / 24),
  )}<tail marker="the-very-end" />\n</root>\n`

  async function opened(): Promise<{
    container: Awaited<ReturnType<typeof createApplicationContainer>>
    documentId: string
  }> {
    const runtime = createInMemoryRuntime({
      documents: { '/w/huge.xml': HUGE, '/w/small.xml': '<small />' },
      workspaceRoot: '/w',
    })
    const container = await createApplicationContainer(runtime)
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await workspace.boot('/w')
    const tab = await workspace.openPath('/w/huge.xml')
    return { container, documentId: tab!.documentId }
  }

  it('opens holding a window rather than the whole file', async () => {
    const { container, documentId } = await opened()

    const buffer = container.resolve(WorkspaceTokens.Facade).state.buffers[documentId]

    expect(buffer?.window).toBeDefined()
    expect(buffer!.content.length).toBeLessThan(HUGE.length)
    expect(buffer!.window!.totalBytes).toBe(HUGE.length)
  })

  it('holds a small document whole, as it always did', async () => {
    const { container } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)

    const tab = await workspace.openPath('/w/small.xml')

    expect(workspace.state.buffers[tab!.documentId]?.window).toBeUndefined()
  })

  it('moves the window when the caret leaves it', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const before = workspace.state.buffers[documentId]!

    workspace.setCaret(documentId, before.content.length - 1)

    await waitFor(() =>
      expect(workspace.state.buffers[documentId]!.window!.start).toBeGreaterThan(0),
    )
  })

  it('stays put while the caret is inside what is held', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const before = workspace.state.buffers[documentId]!

    workspace.setCaret(documentId, 10)
    await Promise.resolve()

    expect(workspace.state.buffers[documentId]!.content).toBe(before.content)
  })

  it('saves an edit without destroying the rest of the file', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const storage = container.resolve(StorageTokens.Facade)
    const before = workspace.state.buffers[documentId]!

    workspace.edit(documentId, before.content.replace('n="0"', 'n="EDITED"'))
    await workspace.save(documentId)

    // Writing the buffer would put the window over the whole file; everything
    // outside it has to still be there afterwards.
    const stored = await storage.read('/w/huge.xml')
    expect(stored).toContain('n="EDITED"')
    expect(stored).toContain('marker="the-very-end"')
    // Longer by exactly what the edit added: nothing outside the window moved,
    // and nothing outside it was rewritten.
    expect(stored).toHaveLength(HUGE.length + 'EDITED'.length - '0'.length)
  })

  it('reaches the end of the document without scrolling to it', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)

    await workspace.revealFraction(documentId, 1)

    // At a few hundred kilobytes a page, the end of a large file is thousands
    // of pages away; addressing the position is the only way there (ADR 034).
    const buffer = workspace.state.buffers[documentId]!
    expect(buffer.window!.end).toBe(buffer.window!.totalBytes)
    expect(buffer.content).toContain('marker="the-very-end"')
    expect(buffer.content.trimEnd().endsWith('</root>')).toBe(true)
  })

  it('numbers the first window from line one', async () => {
    const { container, documentId } = await opened()

    const window = container.resolve(WorkspaceTokens.Facade).state.buffers[documentId]!.window!
    expect(window.firstLine).toBe(1)
  })

  /*
   * The report: the gutter is out of sync with the file. CodeMirror numbers the
   * document it holds, and for a windowed file that document begins wherever
   * the window does — so the gutter read `1` beside a line most of the way
   * through an eight-megabyte file.
   */
  it('says which line of the file the last window starts on', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)

    await workspace.revealFraction(documentId, 1)

    const window = workspace.state.buffers[documentId]!.window!
    // Not read straight off the window: counting eight megabytes of line breaks
    // is not a wait the reader agreed to, so the text arrives first and the
    // number follows (ADR 036).
    const editor = container.resolve(EditorTokens.Facade)
    const counted = await until(() => editor.lineAt('/w/huge.xml', window.start, window.totalBytes))

    // The definition of the answer, computed the slow obvious way over the text
    // the test itself wrote.
    expect(counted).toBe(HUGE.slice(0, window.start).split('\n').length)
  })

  it('reports the counting as work while it crosses the file', async () => {
    const { container, documentId } = await opened()
    const centre = container.resolve(TaskTokens.Centre)
    const titles: string[] = []
    centre.completions.subscribe((task) => titles.push(task.title))

    await container.resolve(WorkspaceTokens.Facade).revealFraction(documentId, 1)

    // Counting eight megabytes of line breaks is not instant, and a window that
    // stops answering without saying why reads as a hang (ADR 036).
    await until(async () => (titles.length > 0 ? titles : null))
    expect(titles).toContain('Counting the lines of huge.xml')
  })

  /*
   * The report: clicking a problem did not place the caret when the finding was
   * outside the open window — and, it turned out, not when it was inside one
   * either. Moving the window is what follows a reader; landing the caret is
   * what sends them somewhere, and only the first was implemented (ADR 040).
   */
  it('lands the caret on a byte the window already covers', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const before = workspace.state.buffers[documentId]!

    // Inside the first window, so nothing is read and nothing moves.
    await workspace.revealByte(documentId, 200)

    const after = workspace.state.buffers[documentId]!
    expect(after.content).toBe(before.content)
    expect(after.caret).toBe(200)
  })

  it('lands the caret on a byte the window has to move for', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const target = HUGE.indexOf('marker="the-very-end"')

    await workspace.revealByte(documentId, target)

    const buffer = workspace.state.buffers[documentId]!
    expect(buffer.window!.start).toBeLessThanOrEqual(target)
    expect(buffer.window!.end).toBeGreaterThanOrEqual(target)
    // On the finding, not at the start of whatever was loaded.
    expect(buffer.content.slice(buffer.caret, buffer.caret + 6)).toBe('marker')
  })

  it('comes back to the start again', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)

    await workspace.revealFraction(documentId, 1)
    await workspace.revealFraction(documentId, 0)

    expect(workspace.state.buffers[documentId]!.window!.start).toBe(0)
  })

  it('checks a window as a fragment, not as a whole document', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const editor = container.resolve(EditorTokens.Facade)
    const held = workspace.state.buffers[documentId]!.content

    // The reported defect: a valid document whose last line is `</root>` was
    // shown "missing closing tag </root>", because the head of it was being
    // checked as though it were all of it.
    const asWhole = editor.diagnose(documentId, held).map((finding) => finding.code)
    const asFragment = editor
      .diagnose(documentId, held, { partial: true })
      .map((finding) => finding.code)

    expect(asWhole).toContain('missing-close')
    expect(asFragment).not.toContain('missing-close')
  })

  it('does not move the window out from under an unsaved edit', async () => {
    const { container, documentId } = await opened()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    const before = workspace.state.buffers[documentId]!

    workspace.edit(documentId, `${before.content}<unsaved />`)
    workspace.setCaret(documentId, 0)
    await Promise.resolve()

    // Replacing the text with another part of the file would discard the edit.
    expect(workspace.state.buffers[documentId]!.content).toContain('<unsaved />')
  })
})
