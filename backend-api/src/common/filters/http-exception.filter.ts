import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Request, Response } from "express";

/**
 * Standardizes every ERROR response as { error: { code, message, details?,
 * requestId } } without leaking internals (stack traces, raw Prisma error
 * text, SQL) to the client. Deliberately does NOT touch success response
 * shapes — those stay exactly as each controller already returns them, so
 * this is additive for admin-web/Flutter: no existing success-path parsing
 * breaks, only error handling gets consistent for the first time.
 *
 * Prisma's "known request errors" are mapped to the HTTP code they actually
 * mean (P2025 not-found -> 404, P2002 unique conflict -> 409) instead of
 * falling through to an unhandled 500 with Prisma's internal message, which
 * is what happens everywhere today (see audit finding #4).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("ExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = request.requestId;

    const { status, code, message, details } = this.resolve(exception);

    if (status >= 500) {
      this.logger.error(
        `[${requestId}] ${request.method} ${request.url} -> ${status} ${code}: ${
          exception instanceof Error ? exception.stack : JSON.stringify(exception)
        }`
      );
    } else {
      this.logger.warn(`[${requestId}] ${request.method} ${request.url} -> ${status} ${code}: ${message}`);
    }

    response.status(status).json({
      error: { code, message, ...(details ? { details } : {}), requestId },
    });
  }

  private resolve(exception: unknown): {
    status: number;
    code: string;
    message: string;
    details?: unknown;
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === "string" ? body : ((body as any)?.message ?? exception.message);
      return {
        status,
        code: HttpStatus[status] ?? "HTTP_ERROR",
        message: Array.isArray(message) ? message.join("; ") : message,
        details: typeof body === "object" ? (body as any)?.details : undefined,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case "P2025":
          return { status: 404, code: "NOT_FOUND", message: "The requested record doesn't exist" };
        case "P2002":
          return {
            status: 409,
            code: "CONFLICT",
            message: "A record with the same unique value already exists",
            details: exception.meta,
          };
        case "P2003":
          return {
            status: 409,
            code: "FOREIGN_KEY_CONSTRAINT",
            message: "This action references a record that doesn't exist or can't be removed",
          };
        default:
          this.logger.error(`Unmapped Prisma error ${exception.code}: ${exception.message}`);
          return { status: 500, code: "DATABASE_ERROR", message: "A database error occurred" };
      }
    }

    return { status: 500, code: "INTERNAL_ERROR", message: "Something went wrong on our end" };
  }
}
