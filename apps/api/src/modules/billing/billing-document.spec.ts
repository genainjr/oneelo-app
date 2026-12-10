import { BadRequestException } from '@nestjs/common';
import {
  isValidCnpj,
  isValidCpf,
  maskDocument,
  normalizeDocument,
  validateAndDetectDocument,
} from './billing-document.util';

describe('billing-document.util', () => {
  it('normaliza removendo pontuação', () => {
    expect(normalizeDocument('12.345.678/0001-95')).toBe('12345678000195');
  });

  it('valida CPF válido e rejeita inválido ou dígitos repetidos', () => {
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('52998224726')).toBe(false);
    expect(isValidCpf('11111111111')).toBe(false);
  });

  it('valida CNPJ válido e rejeita inválido ou dígitos repetidos', () => {
    expect(isValidCnpj('11222333000181')).toBe(true);
    expect(isValidCnpj('11222333000182')).toBe(false);
    expect(isValidCnpj('00000000000000')).toBe(false);
  });

  it('detecta tipo e lança BadRequestException para documento inválido', () => {
    expect(validateAndDetectDocument('529.982.247-25')).toEqual({
      type: 'CPF',
      digits: '52998224725',
    });
    expect(validateAndDetectDocument('11.222.333/0001-81')).toEqual({
      type: 'CNPJ',
      digits: '11222333000181',
    });
    expect(() => validateAndDetectDocument('12345')).toThrow(BadRequestException);
  });

  it('mascara CPF e CNPJ para logs sem expor dígitos centrais', () => {
    expect(maskDocument('52998224725')).toBe('529.***.***-25');
    expect(maskDocument('11222333000181')).toBe('11.***.***/0001-81');
  });
});
