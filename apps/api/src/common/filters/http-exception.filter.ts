import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (!(exception instanceof HttpException)) {
      console.error('[HttpExceptionFilter] Unhandled Exception:', exception);
    }

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;
    const exceptionPayload =
      exceptionResponse && typeof exceptionResponse === 'object'
        ? (exceptionResponse as Record<string, unknown>)
        : null;

    const message =
      exception instanceof HttpException
        ? exceptionPayload?.message ?? exceptionResponse ?? exception.message
        : 'Erro interno do servidor. Tente novamente mais tarde.';
    const code =
      typeof exceptionPayload?.code === 'string'
        ? exceptionPayload.code
        : undefined;

    const requerConfirmacao =
      typeof exceptionPayload?.requerConfirmacao === 'boolean'
        ? exceptionPayload.requerConfirmacao
        : undefined;
    const conflitos = Array.isArray(exceptionPayload?.conflitos)
      ? exceptionPayload.conflitos
      : undefined;
    const feature =
      typeof exceptionPayload?.feature === 'string'
        ? exceptionPayload.feature
        : undefined;
    const limit =
      typeof exceptionPayload?.limit === 'string'
        ? exceptionPayload.limit
        : undefined;
    const current =
      typeof exceptionPayload?.current === 'number'
        ? exceptionPayload.current
        : undefined;
    const max =
      typeof exceptionPayload?.max === 'number'
        ? exceptionPayload.max
        : undefined;
    const requiredPlan =
      typeof exceptionPayload?.requiredPlan === 'string'
        ? exceptionPayload.requiredPlan
        : undefined;
    const existingTicket =
      exceptionPayload?.existingTicket &&
      typeof exceptionPayload.existingTicket === 'object'
        ? exceptionPayload.existingTicket
        : undefined;

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      message,
      ...(code ? { code } : {}),
      ...(requerConfirmacao !== undefined ? { requerConfirmacao } : {}),
      ...(conflitos ? { conflitos } : {}),
      ...(feature ? { feature } : {}),
      ...(limit ? { limit } : {}),
      ...(current !== undefined ? { current } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(requiredPlan ? { requiredPlan } : {}),
      ...(existingTicket ? { existingTicket } : {}),
    });
  }
}
