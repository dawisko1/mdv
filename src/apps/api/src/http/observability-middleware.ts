import type { NextFunction, Request, Response } from 'express'
import type { Logger } from '@xmled/observability/abstractions'

/**
 * Header carrying the trace, in and out.
 *
 * Accepting it lets a caller — the web app, a gateway, a test — join a trace
 * it already started; returning it lets a user report the identifier of the
 * exact request that failed.
 */
export const TRACE_HEADER = 'x-request-id'

/**
 * Request carrying its own logger.
 */
export interface TracedRequest extends Request {
  /** Logger scoped and traced for this request. */
  logger?: Logger
  /** Trace the request runs under. */
  traceId?: string
}

/**
 * Gives every request a trace and records how it went.
 *
 * One record per request, with method, path, status and duration, all under a
 * trace shared by everything the request touches. That is the difference
 * between a log and an instrument: the line is queryable and joins up with the
 * rest of the work.
 *
 * @param logger - Root logger of the server.
 * @returns Express middleware.
 */
export function observeRequests(logger: Logger) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const traced = request as TracedRequest
    const incoming = request.header(TRACE_HEADER)
    const requestLogger = logger
      .child('http')
      .withTrace(incoming && incoming.length > 0 ? incoming : undefined, {
        method: request.method,
        path: request.path,
      })

    traced.logger = requestLogger
    traced.traceId = requestLogger.traceIdentity.traceId
    response.setHeader(TRACE_HEADER, traced.traceId)

    const started = Date.now()
    response.on('finish', () => {
      const durationMs = Date.now() - started
      const context = { status: response.statusCode, durationMs }
      if (response.statusCode >= 500) {
        requestLogger.error('request failed', context)
      } else if (response.statusCode >= 400) {
        requestLogger.warn('request refused', context)
      } else {
        requestLogger.info('request served', context)
      }
    })

    next()
  }
}

/**
 * Reads the logger a request was given.
 *
 * @param request - Request being handled.
 * @param fallback - Logger used before the middleware ran.
 * @returns The request logger, or the fallback.
 */
export function loggerOf(request: Request, fallback: Logger): Logger {
  return (request as TracedRequest).logger ?? fallback
}

/**
 * Reads the trace a request runs under.
 *
 * @param request - Request being handled.
 * @returns The trace identifier, or `unknown` before the middleware ran.
 */
export function traceOf(request: Request): string {
  return (request as TracedRequest).traceId ?? 'unknown'
}
