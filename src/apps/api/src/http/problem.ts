import {
  DocumentNotFoundError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidDocumentError,
  RegistrationError,
  UnauthenticatedError,
} from '@xmled/api-domain'

/**
 * What the client is told about a failure.
 *
 * One shape for every error, so a client can branch on `status` and `code`
 * instead of parsing prose — and always a `traceId`, so a user reporting a
 * problem hands over the exact thread to pull in the logs.
 */
export interface Problem {
  /** HTTP status to answer with. */
  readonly status: number
  /** Machine readable identifier of the failure. */
  readonly code: string
  /** Sentence safe to show a user. */
  readonly message: string
  /** Trace the failure was recorded under. */
  readonly traceId: string
}

/**
 * Shape TSOA raises when a request fails validation.
 */
interface ValidationLike {
  readonly status: number
  readonly name: string
  readonly message: string
  readonly fields?: Readonly<Record<string, unknown>>
}

/**
 * Translates a thrown value into the answer the boundary should give.
 *
 * The default used to be 500 for everything the handler did not recognise,
 * which is how an authentication refusal reached the browser as "internal
 * server error": the meaning was lost at the boundary. Each refusal now maps
 * to the status that states it.
 *
 * @param thrown - Value thrown while handling the request.
 * @param traceId - Trace the failure was recorded under.
 * @returns The problem to serialise.
 */
export function toProblem(thrown: unknown, traceId: string): Problem {
  if (thrown instanceof UnauthenticatedError) {
    return { status: 401, code: 'unauthenticated', message: thrown.message, traceId }
  }
  if (thrown instanceof InvalidCredentialsError) {
    return { status: 401, code: 'invalid-credentials', message: thrown.message, traceId }
  }
  if (thrown instanceof ForbiddenError) {
    return { status: 403, code: 'forbidden', message: thrown.message, traceId }
  }
  if (thrown instanceof RegistrationError) {
    return { status: 422, code: 'registration-refused', message: thrown.message, traceId }
  }
  if (thrown instanceof DocumentNotFoundError) {
    return { status: 404, code: 'document-not-found', message: thrown.message, traceId }
  }
  if (thrown instanceof InvalidDocumentError) {
    return { status: 422, code: 'document-refused', message: thrown.message, traceId }
  }
  const validation = asValidationError(thrown)
  if (validation) {
    return {
      status: 422,
      code: 'invalid-request',
      message: validation.message || 'The request body is not valid',
      traceId,
    }
  }
  return {
    status: 500,
    code: 'internal-error',
    message: 'Unexpected server error',
    traceId,
  }
}

/**
 * Recognises the validation error TSOA raises.
 *
 * It is matched structurally rather than by import, because taking the class
 * from the generated layer would make this module depend on generated code.
 */
function asValidationError(thrown: unknown): ValidationLike | null {
  if (typeof thrown !== 'object' || thrown === null) {
    return null
  }
  const candidate = thrown as Partial<ValidationLike>
  return candidate.name === 'ValidateError' && typeof candidate.message === 'string'
    ? (candidate as ValidationLike)
    : null
}
