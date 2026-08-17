import type { HttpClient } from './http-client'
import type { DocumentDto, DocumentInput, SessionDto } from './types'

/**
 * Endpoints of the XMLED API.
 *
 * One method per route, no logic: hosts wrap it in their own adapters to
 * satisfy the domain ports.
 */
export class XmledClient {
  /**
   * Creates the client.
   *
   * @param http - Transport used for every call.
   */
  public constructor(private readonly http: HttpClient) {}

  /**
   * Registers an account.
   *
   * @param input - Address, display name, and password.
   * @returns The session of the new account.
   */
  public register(input: {
    readonly email: string
    readonly name: string
    readonly password: string
  }): Promise<SessionDto> {
    return this.http.post<SessionDto>('/auth/register', input)
  }

  /**
   * Signs an account in.
   *
   * @param input - Address and password.
   * @returns The session of the account.
   */
  public signIn(input: { readonly email: string; readonly password: string }): Promise<SessionDto> {
    return this.http.post<SessionDto>('/auth/login', input)
  }

  /**
   * Exchanges a refresh token for a fresh session.
   *
   * @param refreshToken - Token issued at the previous sign-in.
   * @returns The new session.
   */
  public refresh(refreshToken: string): Promise<SessionDto> {
    return this.http.post<SessionDto>('/auth/refresh', { refreshToken })
  }

  /**
   * Reads the health of the server.
   *
   * @returns What the server reports about itself.
   */
  public health(): Promise<{ status: string; engine?: string; database?: string }> {
    return this.http.get('/health')
  }

  /**
   * Lists the documents of the signed-in account.
   *
   * @returns Every document, contents included.
   */
  public documents(): Promise<DocumentDto[]> {
    return this.http.get<DocumentDto[]>('/documents')
  }

  /**
   * Reads one document.
   *
   * @param id - Identifier of the document.
   * @returns The document.
   */
  public document(id: string): Promise<DocumentDto> {
    return this.http.get<DocumentDto>(`/documents/${encodeURIComponent(id)}`)
  }

  /**
   * Creates or replaces a document.
   *
   * @param id - Identifier of the document.
   * @param input - Path, title and content.
   * @returns The stored document.
   */
  public saveDocument(id: string, input: DocumentInput): Promise<DocumentDto> {
    return this.http.put<DocumentDto>(`/documents/${encodeURIComponent(id)}`, input)
  }

  /**
   * Removes a document.
   *
   * @param id - Identifier of the document.
   * @returns A promise settled once the document is gone.
   */
  public deleteDocument(id: string): Promise<void> {
    return this.http.delete<void>(`/documents/${encodeURIComponent(id)}`)
  }
}
