import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  createApplicationContainer,
  indexWorkspaceGraph,
  observabilityConfig,
} from '@xmled/app-config'
import type { Container } from '@xmled/ioc'
import {
  ConsoleLogDriver,
  Logger,
  PlatformTimeSource,
  RandomTraceFactory,
} from '@xmled/observability'
import { ApiError, HttpClient, XmledClient, type SessionDto } from '@xmled/sdk'
import { ContainerProvider, Workbench } from '@xmled/workbench'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { HttpStorageDriver } from '@xmled/storage-drivers'
import { LocalPreferencesRepository, LocalSessionRepository } from './adapters/http-adapters'
import { SessionStore } from './session/session-store'
import { SignInScreen } from './screens/sign-in-screen'
import { BootingScreen, FailureScreen } from './screens/status-screen'

const WORKSPACE_ROOT = '/workspace'

/** What the application is doing right now. */
type Phase =
  | { readonly kind: 'signed-out' }
  | { readonly kind: 'booting'; readonly step: string }
  | { readonly kind: 'ready'; readonly container: Container }
  | { readonly kind: 'failed'; readonly error: unknown }

/**
 * Root component of the browser host.
 *
 * It owns the four states a user can actually be in — signed out, starting,
 * working, broken — and gives each one a screen. The workbench below is the
 * same code the desktop runs; only the bindings differ.
 *
 * @returns The rendered application.
 */
export function App(): ReactElement {
  const sessions = useMemo(() => new SessionStore(), [])
  const [phase, setPhase] = useState<Phase>({ kind: 'booting', step: 'Checking your session' })

  const logger = useMemo(
    () =>
      new Logger(new ConsoleLogDriver(), new PlatformTimeSource(), new RandomTraceFactory(), {
        severity: observabilityConfig.severity,
        scope: 'web',
      }),
    [],
  )

  const client = useMemo(
    () =>
      new XmledClient(
        new HttpClient({
          baseUrl: import.meta.env.VITE_API_URL ?? '/api',
          accessToken: () => sessions.read()?.accessToken ?? null,
          onExchange: (exchange) => {
            logger.child('api').log(exchange.status >= 400 ? 'warning' : 'debug', 'api exchange', {
              ...exchange,
            })
          },
        }),
      ),
    [logger, sessions],
  )

  const boot = useCallback(async (): Promise<void> => {
    if (!sessions.read()) {
      setPhase({ kind: 'signed-out' })
      return
    }
    setPhase({ kind: 'booting', step: 'Loading your documents' })

    const scoped = logger.child('boot').withTrace()
    try {
      const container = await scoped.measureAsync('web.boot', async () => {
        const built = await createApplicationContainer({
          workspaceRoot: WORKSPACE_ROOT,
          scope: 'web',
          storage: new HttpStorageDriver(client, { root: WORKSPACE_ROOT }),
          preferences: new LocalPreferencesRepository(),
          sessions: new LocalSessionRepository(),
          logDriver: new ConsoleLogDriver(),
        })
        await built.resolve(WorkspaceTokens.Facade).boot(WORKSPACE_ROOT)
        await indexWorkspaceGraph(built, WORKSPACE_ROOT)
        return built
      })
      setPhase({ kind: 'ready', container })
    } catch (failure) {
      // An expired token is not a breakage: ask for credentials instead of
      // showing an error the user cannot act on.
      if (failure instanceof ApiError && failure.isUnauthorized) {
        scoped.info('session expired, asking for credentials')
        sessions.clear()
        setPhase({ kind: 'signed-out' })
        return
      }
      scoped.error('the workspace could not be opened', {
        reason: failure instanceof Error ? failure.message : String(failure),
      })
      setPhase({ kind: 'failed', error: failure })
    }
  }, [client, logger, sessions])

  useEffect(() => {
    void boot()
  }, [boot])

  const onSignedIn = useCallback(
    (session: SessionDto) => {
      sessions.write(session)
      void boot()
    },
    [boot, sessions],
  )

  const signOut = useCallback(() => {
    sessions.clear()
    setPhase({ kind: 'signed-out' })
  }, [sessions])

  switch (phase.kind) {
    case 'signed-out':
      return <SignInScreen client={client} logger={logger} onSignedIn={onSignedIn} />
    case 'booting':
      return <BootingScreen step={phase.step} />
    case 'failed':
      return <FailureScreen error={phase.error} onRetry={() => void boot()} onSignOut={signOut} />
    default:
      return (
        <ContainerProvider container={phase.container}>
          <Workbench />
        </ContainerProvider>
      )
  }
}
