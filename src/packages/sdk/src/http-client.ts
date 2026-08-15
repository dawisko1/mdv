import type { ApiErrorBody } from './types'

/**
 * Raised when the API answers with a failure status.
 */
export class ApiError extends Error {
  /**
   * Creates the error.
   *
   * @param status - HTTP status returned by the API.
   * @param body - Payload the API returned.
   */
  public constructor(
    public readonly status: number,
    public readonly body: ApiErrorBody,
  ) {
    super(body.message)
    this.name = 'ApiError'
  }
}

/**
 * Settings of an {@link HttpClient}.
 */
export interface HttpClientOptions {
  /** Base URL of the API, without a trailing slash. */
  readonly baseUrl: string
  /** Returns the access token to send when there is one. */
  readonly accessToken?: () => string | null
  /** Fetch implementation, injected so tests need no network. */
  readonly fetch?: typeof globalThis.fetch
}

/**
 * Thin JSON transport: URLs, headers, status handling.
 *
 * Keeping it separate from the endpoint methods is what lets a test swap the
 * transport without stubbing the whole client.
 */
export class HttpClient {
  /**
   * Creates the client.
   *
   * @param options - Base URL, token source, and fetch implementation.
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

  /** Sends one request and decodes its answer. */
  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    const request = this.options.fetch ?? globalThis.fetch
    const token = this.options.accessToken?.()
    const response = await request(`${this.options.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const payload: unknown = response.status === 204 ? null : await response.json()
    if (!response.ok) {
      throw new ApiError(response.status, payload as ApiErrorBody)
    }
    return payload as T
  }
}
