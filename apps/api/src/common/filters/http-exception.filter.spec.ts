import { ArgumentsHost, ForbiddenException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  it('preserva o codigo de negocio de uma HttpException', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/api/auth/login' }),
      }),
    } as unknown as ArgumentsHost;

    new HttpExceptionFilter().catch(
      new ForbiddenException({
        code: 'ACCOUNT_PENDING_ACTIVATION',
        message: 'Sua conta ainda não foi ativada.',
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        path: '/api/auth/login',
        code: 'ACCOUNT_PENDING_ACTIVATION',
        message: 'Sua conta ainda não foi ativada.',
      }),
    );
  });

  it('preserva requerConfirmacao e conflitos de uma ConflictException', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/api/escalas/dias/dia-1/itens' }),
      }),
    } as unknown as ArgumentsHost;

    new HttpExceptionFilter().catch(
      new (require('@nestjs/common').ConflictException)({
        message: 'Aviso de transição de local.',
        requerConfirmacao: true,
        conflitos: [{ tipo: 'AVISO', motivo: 'TRANSICAO_LOCAL' }],
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        path: '/api/escalas/dias/dia-1/itens',
        message: 'Aviso de transição de local.',
        requerConfirmacao: true,
        conflitos: [{ tipo: 'AVISO', motivo: 'TRANSICAO_LOCAL' }],
      }),
    );
  });

  it('preserva metadados estruturados de plano (feature, limit, current, max, requiredPlan)', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/api/membros' }),
      }),
    } as unknown as ArgumentsHost;

    new HttpExceptionFilter().catch(
      new ForbiddenException({
        code: 'PLAN_LIMIT_REACHED',
        message: 'Limite de membros ativos (50) atingido.',
        feature: 'memberImportSpreadsheet',
        limit: 'maxActiveMembers',
        current: 50,
        max: 50,
        requiredPlan: 'BASICO',
      }),
      host,
    );

    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        path: '/api/membros',
        code: 'PLAN_LIMIT_REACHED',
        feature: 'memberImportSpreadsheet',
        limit: 'maxActiveMembers',
        current: 50,
        max: 50,
        requiredPlan: 'BASICO',
      }),
    );
  });
});
