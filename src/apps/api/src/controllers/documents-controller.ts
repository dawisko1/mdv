import { Body, Controller, Get, Path, Put, Request, Route, Security, Tags } from 'tsoa'
import type { Account } from '@xmled/api-domain'

/**
 * A document as the API exposes it.
 */
export interface DocumentResponse {
  /** Workspace-unique identifier. */
  readonly id: string
  /** Path inside the workspace. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** XML source. */
  readonly content: string
}

/**
 * Body of a document write.
 */
export interface DocumentBody {
  /** Path inside the workspace. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** XML source. */
  readonly content: string
}

/**
 * Request carrying the account resolved by the authentication middleware.
 */
interface AuthenticatedRequest {
  /** Account behind the bearer token. */
  readonly user: Account
}

/**
 * Documents of the signed-in account.
 *
 * Phase 2: the storage repository is bound in the container exactly as the
 * desktop binds SQLite, so the same domain code serves both.
 */
@Route('documents')
@Tags('Documents')
@Security('bearer')
export class DocumentsController extends Controller {
  /**
   * Lists the documents of the signed-in account.
   *
   * @param request - Request carrying the authenticated account.
   * @returns Every document of the account.
   */
  @Get()
  public async list(@Request() request: AuthenticatedRequest): Promise<DocumentResponse[]> {
    void request.user
    return []
  }

  /**
   * Reads one document.
   *
   * @param id - Identifier of the document.
   * @param request - Request carrying the authenticated account.
   * @returns The document.
   */
  @Get('{id}')
  public async read(
    @Path() id: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DocumentResponse> {
    void request.user
    return { id, path: `${id}.xml`, title: id, content: '<document />' }
  }

  /**
   * Creates or replaces a document.
   *
   * @param id - Identifier of the document.
   * @param body - Path, title and content.
   * @param request - Request carrying the authenticated account.
   * @returns The stored document.
   */
  @Put('{id}')
  public async save(
    @Path() id: string,
    @Body() body: DocumentBody,
    @Request() request: AuthenticatedRequest,
  ): Promise<DocumentResponse> {
    void request.user
    return { id, ...body }
  }
}
