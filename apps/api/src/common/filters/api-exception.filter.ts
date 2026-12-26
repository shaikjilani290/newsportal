import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ZodError } from 'zod';
import type { Request, Response } from 'express';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ApiException');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const zod = exception instanceof ZodError ? exception : null;
    const status = exception instanceof HttpException ? exception.getStatus() : zod ? HttpStatus.BAD_REQUEST : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = exception instanceof HttpException ? exception.getResponse() : null;
    const message =
      zod
        ? zod.issues.map((issue) => (issue.path.length ? issue.path.join('.') + ': ' + issue.message : issue.message)).join('; ')
        : typeof payload === 'string'
          ? payload
          : payload && typeof payload === 'object' && 'message' in payload
            ? (payload as { message: unknown }).message
            : 'Internal server error';
    if (status >= 500) {
      this.logger.error(
        String(request.method) + ' ' + String(request.url) + ' -> ' + status,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    response.status(status).json({
      statusCode: status,
      message,
      path: request.url,
      requestId: response.getHeader('x-request-id') ?? null,
      timestamp: new Date().toISOString(),
    });
  }
}
