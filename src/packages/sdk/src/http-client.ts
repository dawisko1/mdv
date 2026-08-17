import type { ApiErrorBody } from './types'

/**
 * Raised when the API answers with a failure status, or cannot be reached.
 *
 * It keeps what the boundary said — the status, the machine readable code and
 * the trace — so a user interface can decide whether to ask for credentials,
 * offer a retry, or show a reference the user can quote.
 */
export class ApiError extends Error {
  /**
   * Creates the error.
   *
   * @param status - HTTP status, or 0 when the request never completed.
   * @param body - Payload the API returned.
   */
  public constructor(
    public readonly status: number,
    public readonly body: ApiErrorBody,
  ) {
    super(body.message)
    this.name = 'ApiError'
  }

  /** Machine readable identifier of the failure. */
  public get code(): string {
    return this.body.code ?? 'unknown'
  }

  /** Trace the server recorded the failure under, when it gave one. */
  public get traceId(): string | undefined {
    return this.body.traceId
  }

  /** True when the request needs credentials the client did not have. */
  public get isUnauthorized(): boolean {
    return this.status === 401
  }

  /** True when the server was never reached. */
  public get isOffline(): boolean {
    return this.status === 0
  }

  /** True when the failure is the server's own fault. */
  public get isServerFault(): boolean {
    return this.status >= 500
  }
}

/**
 * Settings of an {@link HttpClient}.
 */
export interface HttpClientOptions {
  /** Base URL of the API, without a trailing slash. */
  readonly baseUrl: string
  /** Returns the access token to send, when there is one. */
  readonly accessToken?: () => string | null
  /** Fetch implementation, injected so tests need no network. */
  readonly fetch?: typeof globalThis.fetch
  /** Called with every exchange, for observability at the edge. */
  readonly onExchange?: (exchange: {
    readonly method: string
    readonly path: string
    readonly status: number
    readonly durationMs: number
    readonly traceId?: string
  }) => void
}

/**
 * Thin JSON transport: URLs, headers, status handling.
 *
 * It never throws anything but {@link ApiError}, so a caller has one thing to
 * catch and one shape to branch on — including when the server is unreachable
 * or answers with something that is not JSON at all, which is exactly when a
 * client is most likely to report the wrong thing.
 */
export class HttpClient {
  /**
   * Creates the client.
   *
   * @param options - Base URL, token source and fetch implementation.
   */
  public constructor(private readonly options: HttpClientOptions) {}

  /**
   * Performs a GET request.
   *
   * @param path - Path appended to the base URL.
   * @returns The decoded response body.
   */
  public get<T>(path: string): Promise<T> {
    return this.send<T>('GET', path)
  }

  /**
   * Performs a POST request.
   *
   * @param path - Path appended to the base URL.
   * @param body - Payload to encode as JSON.
   * @returns The decoded response body.
   */
  public post<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>('POST', path, body)
  }

  /**
   * Performs a PUT request.
   *
   * @param path - Path appended to the base URL.
   * @param body - Payload to encode as JSON.
   * @returns The decoded response body.
   */
  public put<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>('PUT', path, body)
  }

  /**
   * Performs a DELETE request.
   *
   * @typeParam T - Shape of the decoded answer.
   * @param path - Path appended to the base URL.
   * @returns The decoded answer, which a 204 leaves undefined.
   */
  public delete<T>(path: string): Promise<T> {
    return this.send<T>('DELETE', path)
  }

  /** Sends one request and decodes its answer. */
  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    const request = this.options.fetch ?? globalThis.fetch
    const token = this.options.accessToken?.()
    const started = Date.now()

    let response: Response
    try {
      response = await request(`${this.options.baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    } catch (failure) {
      this.report(method, path, 0, started)
      throw new ApiError(0, {
        message: `The server could not be reached: ${
          failure instanceof Error ? failure.message : String(failure)
        }`,
        code: 'unreachable',
      })
    }

    const payload = await readBody(response)
    this.report(method, path, response.status, started, response.headers.get('x-request-id'))

    if (!response.ok) {
      throw new ApiError(response.status, asErrorBody(payload, response.status))
    }
    return payload as T
  }

  /** Hands one exchange to the observer, when the host installed one. */
  private report(
    method: string,
    path: string,
    status: number,
    started: number,
    traceId?: string | null,
  ): void {
    this.options.onExchange?.({
      method,
      path,
      status,
      durationMs: Date.now() - started,
      ...(traceId ? { traceId } : {}),
    })
  }
}

/**
 * Reads a response body without assuming it is JSON.
 *
 * A gateway timing out, a proxy returning HTML or an empty error body would
 * otherwise throw a parse error, and the client would report that instead of
 * what the server actually said.
 */
async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return null
  }
  const text = await response.text()
  if (text.length === 0) {
    return null
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return { message: text.slice(0, 500) }
  }
}

/**
 * Normalises whatever a failing response carried into an error body.
 */
function asErrorBody(payload: unknown, status: number): ApiErrorBody {
  if (typeof payload === 'object' && payload !== null && 'message' in payload) {
    return payload as ApiErrorBody
  }
  return { message: `The request failed with status ${status}`, code: 'unknown' }
}
