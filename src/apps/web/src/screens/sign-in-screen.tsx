import { useState, type FormEvent, type ReactElement } from 'react'
import { ApiError, type SessionDto, type XmledClient } from '@xmled/sdk'
import type { Logger } from '@xmled/observability/abstractions'
import { AppScreen, Button, Callout, Field } from '@xmled/ui'

/**
 * Props of {@link SignInScreen}.
 */
export interface SignInScreenProps {
  /** Client the credentials are sent to. */
  readonly client: XmledClient
  /** Instrument this screen reports through. */
  readonly logger: Logger
  /** Called once the account is signed in. */
  readonly onSignedIn: (session: SessionDto) => void
}

type Mode = 'sign-in' | 'register'

/**
 * Asks for credentials, and creates an account when asked to.
 *
 * The API refuses everything without a token, so this is the first screen of
 * the web product rather than a detail behind a menu.
 *
 * @param props - Screen props.
 * @returns The rendered screen.
 */
export function SignInScreen({ client, logger, onSignedIn }: SignInScreenProps): ReactElement {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [failure, setFailure] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)

  const registering = mode === 'register'

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setBusy(true)
    setFailure(null)

    const scoped = logger.child('sign-in').withTrace(undefined, { mode })
    const session = await scoped.unsafeAsync(
      registering ? 'account.register' : 'account.sign-in',
      () =>
        registering
          ? client.register({ email, name, password })
          : client.signIn({ email, password }),
      {
        severity: 'warning',
        fallback: (error) => {
          setFailure(
            error instanceof ApiError ? error : new ApiError(0, { message: error.message }),
          )
          return null
        },
      },
    )

    setBusy(false)
    if (session) {
      scoped.info('signed in', { email: session.account.email })
      onSignedIn(session)
    }
  }

  return (
    <AppScreen
      title={registering ? 'Create an account' : 'Sign in'}
      subtitle={
        registering
          ? 'Your documents live with your account, so the workbench opens the same way anywhere.'
          : 'The workbench needs an account before it can open your documents.'
      }
      busy={busy}
      footer={
        <>
          <span>{registering ? 'Already have an account?' : 'No account yet?'}</span>
          <Button
            variant="ghost"
            onClick={() => {
              setFailure(null)
              setMode(registering ? 'sign-in' : 'register')
            }}
          >
            {registering ? 'Sign in' : 'Create one'}
          </Button>
        </>
      }
    >
      {failure ? (
        <Callout tone="danger" title={headlineFor(failure)} reference={failure.traceId}>
          {failure.message}
        </Callout>
      ) : null}

      <form onSubmit={(event) => void submit(event)} noValidate>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            disabled={busy}
            onChange={(event) => setEmail(event.target.value)}
          />
          {registering ? (
            <Field
              label="Display name"
              autoComplete="name"
              required
              value={name}
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
            />
          ) : null}
          <Field
            label="Password"
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            required
            value={password}
            disabled={busy}
            {...(registering ? { hint: 'At least 12 characters.' } : {})}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Button variant="primary" block type="submit" disabled={busy}>
            {busy ? 'Working…' : registering ? 'Create account' : 'Sign in'}
          </Button>
        </div>
      </form>
    </AppScreen>
  )
}

/**
 * Turns a failure into a headline that tells the user what to do.
 *
 * The server distinguishes "wrong credentials" from "we could not reach the
 * server"; repeating that distinction here is the whole point of carrying the
 * code across the boundary.
 */
function headlineFor(error: ApiError): string {
  if (error.isOffline) {
    return 'The server could not be reached'
  }
  if (error.code === 'invalid-credentials' || error.isUnauthorized) {
    return 'Those credentials were not accepted'
  }
  if (error.code === 'registration-refused') {
    return 'That account could not be created'
  }
  if (error.isServerFault) {
    return 'The server had a problem'
  }
  return 'That did not work'
}
