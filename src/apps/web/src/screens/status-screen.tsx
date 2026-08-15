import type { ReactElement } from 'react'
import { ApiError } from '@xmled/sdk'
import { AppScreen, Button, Callout } from '@xmled/ui'

/**
 * Props of {@link BootingScreen}.
 */
export interface BootingScreenProps {
  /** What the application is doing, in the user's terms. */
  readonly step: string
}

/**
 * Shown while the workbench is coming up.
 *
 * @param props - Screen props.
 * @returns The rendered screen.
 */
export function BootingScreen({ step }: BootingScreenProps): ReactElement {
  return <AppScreen title="Opening your workspace" subtitle={step} busy />
}

/**
 * Props of {@link FailureScreen}.
 */
export interface FailureScreenProps {
  /** What went wrong. */
  readonly error: unknown
  /** Runs the boot again. */
  readonly onRetry: () => void
  /** Offers a way back to the sign-in screen, when one makes sense. */
  readonly onSignOut?: () => void
}

/**
 * Shown when the workbench could not start.
 *
 * The screen this replaces was the word "Starting…", which stayed on screen
 * forever whatever had happened. A user now learns what failed, what to do,
 * and the reference to quote if they ask for help.
 *
 * @param props - Screen props.
 * @returns The rendered screen.
 */
export function FailureScreen({ error, onRetry, onSignOut }: FailureScreenProps): ReactElement {
  const api = error instanceof ApiError ? error : null
  const message = error instanceof Error ? error.message : String(error)

  return (
    <AppScreen
      title="The workspace could not be opened"
      subtitle="Nothing was lost. You can try again, or sign in with another account."
    >
      <Callout tone="danger" title={headlineFor(api)} reference={api?.traceId}>
        {message}
      </Callout>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
        {onSignOut ? (
          <Button variant="outline" onClick={onSignOut}>
            Sign out
          </Button>
        ) : null}
      </div>
    </AppScreen>
  )
}

/** Names the class of failure so the user knows whose problem it is. */
function headlineFor(error: ApiError | null): string {
  if (!error) {
    return 'Something went wrong while starting'
  }
  if (error.isOffline) {
    return 'The server could not be reached'
  }
  if (error.isUnauthorized) {
    return 'Your session has expired'
  }
  if (error.isServerFault) {
    return 'The server had a problem'
  }
  return 'The request was refused'
}
