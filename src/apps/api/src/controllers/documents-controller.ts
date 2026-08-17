import {
  Body,
  Controller,
  Delete,
  Example,
  Get,
  Path,
  Put,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from 'tsoa'
import { ApiTokens, type Account } from '@xmled/api-domain'
import { container } from '../container'

/**
 * A document as the API exposes it.
 */
export interface DocumentResponse {
  /** Workspace-unique identifier. */
  readonly id: string
  /** Path inside the workspace, relative to its root. */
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
  /** Path inside the workspace, relative to its root. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** XML source. */
  readonly content: string
}

/**
 * What the client is told when a request is refused.
 */
export interface ProblemResponse {
  /** Machine readable identifier of the failure. */
  readonly code: string
  /** Sentence safe to show a user. */
  readonly message: string
  /** Trace the failure was recorded under. */
  readonly traceId: string
}

/**
 * Request carrying the account resolved by the authentication middleware.
 */
interface AuthenticatedRequest {
  /** Account behind the bearer token. */
  readonly user: Account
}

/** One document, used as the worked example throughout the generated spec. */
const EXAMPLE: DocumentResponse = {
  id: 'guide',
  path: 'guide.xml',
  title: 'Guide',
  content: '<guide>\n  <reference to="api" />\n</guide>\n',
}

/**
 * Documents of the signed-in account.
 *
 * Controllers hold no rules: each method translates a request into one call on
 * the domain facade resolved from the container. Which engine the documents
 * land in is decided by the driver bound in the composition root, so the same
 * code serves PostgreSQL, SQLite and the in-memory driver (ADR 017).
 */
@Route('documents')
@Tags('Documents')
@Security('bearer')
@Response<ProblemResponse>(401, 'No valid identity was presented')
export class DocumentsController extends Controller {
  /**
   * Lists the documents of the signed-in account.
   *
   * Contents are included, so a client can index a whole workspace in one
   * round trip rather than fetching every document to find its references.
   *
   * @param request - Request carrying the authenticated account.
   * @returns Every document of the account, ordered by path.
   */
  @Get()
  @Example<DocumentResponse[]>([EXAMPLE])
  public async list(@Request() request: AuthenticatedRequest): Promise<DocumentResponse[]> {
    const documents = await container().resolve(ApiTokens.Documents).list(request.user.id)
    return [...documents]
  }

  /**
   * Reads one document.
   *
   * @param id - Identifier of the document.
   * @param request - Request carrying the authenticated account.
   * @returns The document.
   */
  @Get('{id}')
  @Example<DocumentResponse>(EXAMPLE)
  @Response<ProblemResponse>(404, 'The account has no document under that identifier')
  public async read(
    @Path() id: string,
    @Request() request: AuthenticatedRequest,
  ): Promise<DocumentResponse> {
    return container().resolve(ApiTokens.Documents).read(request.user.id, id)
  }

  /**
   * Creates or replaces a document.
   *
   * Idempotent: the identifier is chosen by the client, so repeating the call
   * with the same body leaves the workspace in the same state.
   *
   * @param id - Identifier of the document.
   * @param body - Path, title and content.
   * @param request - Request carrying the authenticated account.
   * @returns The stored document.
   */
  @Put('{id}')
  @Example<DocumentResponse>(EXAMPLE)
  @Response<ProblemResponse>(422, 'The identifier or the path was refused')
  public async save(
    @Path() id: string,
    @Body() body: DocumentBody,
    @Request() request: AuthenticatedRequest,
  ): Promise<DocumentResponse> {
    return container().resolve(ApiTokens.Documents).save(request.user.id, id, body)
  }

  /**
   * Removes a document.
   *
   * @param id - Identifier of the document.
   * @param request - Request carrying the authenticated account.
   */
  @Delete('{id}')
  @SuccessResponse(204, 'Deleted')
  @Response<ProblemResponse>(404, 'The account has no document under that identifier')
  public async remove(@Path() id: string, @Request() request: AuthenticatedRequest): Promise<void> {
    await container().resolve(ApiTokens.Documents).remove(request.user.id, id)
    this.setStatus(204)
  }
}
