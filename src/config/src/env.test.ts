import { BROWSER_ENVIRONMENT } from './env'
import { BROWSER_SAFE_KEYS } from './browser-environment'

/** Publishes settings the way a bundler's `define` does. */
function inject(values: Record<string, string> | undefined): void {
  ;(globalThis as Record<string, unknown>)[BROWSER_ENVIRONMENT] = values
}

/** The settings a reload reads back, as the modules expose them. */
interface Reloaded {
  readonly severity: string
  readonly notificationEdge: string
  readonly edgeThreshold: number
  readonly profiling: boolean
}

/**
 * Re-imports the config modules so they read the environment afresh.
 *
 * Each module builds its settings once, at import; resetting the registry is
 * what makes a changed environment observable in a test.
 */
async function reload(): Promise<Reloaded> {
  jest.resetModules()
  const { observabilityConfig } = await import('./observability')
  const { workbenchConfig } = await import('./workbench')
  const { profilingSettings } = await import('./profiler')
  return {
    severity: observabilityConfig.severity,
    notificationEdge: workbenchConfig.notificationEdge,
    edgeThreshold: workbenchConfig.edgeThreshold,
    profiling: profilingSettings().enabled,
  }
}

afterEach(() => {
  inject(undefined)
  jest.resetModules()
})

describe('reading settings where there is no process', () => {
  /*
   * The defect: a browser has no `process.env`, and a bundler cannot rewrite
   * `process.env[key]` when the key is a variable. Every setting therefore fell
   * back to its default, in silence — changing `.env` did nothing at all.
   */
  it('reads what a bundler injected', async () => {
    inject({ LOG_SEVERITY: 'warning', NOTIFY_EDGE: 'top-left', WORKBENCH_EDGE_THRESHOLD: '99' })

    const settings = await reload()

    expect(settings.severity).toBe('warning')
    expect(settings.notificationEdge).toBe('top-left')
    expect(settings.edgeThreshold).toBe(99)
  })

  it('turns the profiler on from an injected flag', async () => {
    inject({ PROFILER_ENABLE: 'true' })

    expect((await reload()).profiling).toBe(true)
  })

  it('falls back to the defaults when nothing was injected', async () => {
    inject({})

    expect((await reload()).notificationEdge).toBe('bottom-right')
  })

  it('prefers what was injected over the real environment', async () => {
    // A host that injects meant to: a desktop renderer has both a `process`
    // shim and injected values, and the injected ones are the deliberate half.
    process.env.LOG_SEVERITY = 'error'
    inject({ LOG_SEVERITY: 'debug' })

    expect((await reload()).severity).toBe('debug')
    delete process.env.LOG_SEVERITY
  })

  it('still reads the real environment when nothing is injected at all', async () => {
    process.env.NOTIFY_EDGE = 'top-center'

    expect((await reload()).notificationEdge).toBe('top-center')
    delete process.env.NOTIFY_EDGE
  })
})

describe('what a browser bundle is allowed to see', () => {
  it('carries no secrets', () => {
    // `.env` also holds the signing secret, the database password and the token
    // pepper. Anything on this list is published to whoever opens the developer
    // tools, so the list is the security boundary.
    const forbidden = /SECRET|PASSWORD|PEPPER|TOKEN|KEY|DSN|CREDENTIAL/i

    expect(BROWSER_SAFE_KEYS.filter((key) => forbidden.test(key))).toEqual([])
  })

  it('covers every setting the workbench reads at runtime', () => {
    expect(BROWSER_SAFE_KEYS).toEqual(
      expect.arrayContaining([
        'LOG_SEVERITY',
        'PROFILER_ENABLE',
        'NOTIFY_EDGE',
        'WORKBENCH_EDGE_THRESHOLD',
        'INDEX_EXTENSIONS',
      ]),
    )
  })
})
