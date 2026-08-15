import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createApplicationContainer } from '@xmled/app-config'
import { LinkTokens } from '@xmled/link-viewer'
import { WorkspaceTokens } from '@xmled/workspace'
import { EditorTokens } from '@xmled/editor'
import { createInMemoryRuntime } from './in-memory-runtime'
import { MemoryLogger } from './memory-logger'

describe('the fakes stay browser safe', () => {
  /*
   * A Node import reaching this package once broke the Storybook build, which
   * is the whole reason the package exists. The rule is worth a test rather
   * than a comment.
   */
  it('imports no Node built-in', () => {
    const directory = __dirname
    const sources = readdirSync(directory).filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.test.ts'),
    )

    const offenders = sources.filter((file) =>
      /from '(node:|fs|path|crypto|os)'/.test(readFileSync(join(directory, file), 'utf8')),
    )

    expect(sources.length).toBeGreaterThan(0)
    expect(offenders).toEqual([])
  })
})

describe('createInMemoryRuntime', () => {
  it('supplies every boundary the container asks for', () => {
    const runtime = createInMemoryRuntime()

    expect(runtime.workspaceRoot).toBe('/w')
    expect(runtime.files.paths()).toEqual(
      expect.arrayContaining(['/w/guide.xml', '/w/notes.xml', '/w/chapters/prose.xml']),
    )
    expect(runtime.clock.now()).toEqual(expect.any(Number))
  })

  it('accepts a workspace of its own', async () => {
    const runtime = createInMemoryRuntime({
      documents: { '/demo/one.xml': '<one />' },
      workspaceRoot: '/demo',
    })

    expect(await runtime.fileSystem.read('/demo/one.xml')).toBe('<one />')
  })

  it('boots the real application container', async () => {
    const runtime = createInMemoryRuntime()
    const container = await createApplicationContainer(runtime)
    const workspace = container.resolve(WorkspaceTokens.Facade)

    await workspace.boot(runtime.workspaceRoot)
    await container.resolve(LinkTokens.Facade).indexWorkspace(runtime.workspaceRoot)

    expect(workspace.state.ready).toBe(true)
    expect(workspace.state.files.map((file) => file.name)).toEqual([
      'chapters',
      'guide.xml',
      'notes.xml',
    ])
  })

  it('runs the whole product over the fakes', async () => {
    const runtime = createInMemoryRuntime()
    const container = await createApplicationContainer(runtime)
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await workspace.boot(runtime.workspaceRoot)
    await container.resolve(LinkTokens.Facade).indexWorkspace(runtime.workspaceRoot)

    const tab = await workspace.openPath('/w/guide.xml')
    workspace.edit('guide', '<guide id="guide">edited</guide>')
    await workspace.save('guide')

    expect(tab?.documentId).toBe('guide')
    expect(await runtime.fileSystem.read('/w/guide.xml')).toContain('edited')
    expect(
      container.resolve(EditorTokens.Facade).diagnose('guide', '<p>Please seperate it.</p>'),
    ).not.toEqual([])
  })
})

describe('MemoryLogger', () => {
  it('keeps the lines instead of printing them', () => {
    const logger = new MemoryLogger()

    logger.info('booted', { root: '/w' })
    logger.error('failed')

    expect(logger.messagesAt('info')).toEqual(['booted'])
    expect(logger.lines[0]?.context).toEqual({ root: '/w' })
    expect(logger.messagesAt('error')).toEqual(['failed'])
  })
})
