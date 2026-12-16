import { BadRequestException } from '@nestjs/common';
import { BillingDocumentType } from '@prisma/client';

export function normalizeDocument(raw: string): string {
  return (raw ?? '').replace(/\D/g, '');
}

export function isValidCpf(raw: string): boolean {
  const digits = normalizeDocument(raw);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(digits[i]) * (10 - i);
  }
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== Number(digits[9])) {
    return false;
  }

  sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += Number(digits[i]) * (11 - i);
  }
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === Number(digits[10]);
}

export function isValidCnpj(raw: string): boolean {
  const digits = normalizeDocument(raw);
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) {
    return false;
  }

  const calcDigit = (base: string, weights: number[]): number => {
    const sum = weights.reduce(
      (acc, weight, idx) => acc + Number(base[idx]) * weight,
      0,
    );
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(digits[12])) {
    return false;
  }

  const d2 = calcDigit(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(digits[13]);
}

export function validateAndDetectDocument(raw: string): {
  type: BillingDocumentType;
  digits: string;
} {
  const digits = normalizeDocument(raw);
  if (digits.length === 11 && isValidCpf(digits)) {
    return { type: BillingDocumentType.CPF, digits };
  }
  if (digits.length === 14 && isValidCnpj(digits)) {
    return { type: BillingDocumentType.CNPJ, digits };
  }
  throw new BadRequestException(
    'Informe um CPF ou CNPJ válido para cobrança.',
  );
}

export function maskDocument(digits: string): string {
  const clean = normalizeDocument(digits);
  if (clean.length === 11) {
    return `${clean.slice(0, 3)}.***.***-${clean.slice(9)}`;
  }
  if (clean.length === 14) {
    return `${clean.slice(0, 2)}.***.***/${clean.slice(8, 12)}-${clean.slice(12)}`;
  }
  return '***';
}

export function formatCpf(raw?: string | null): string {
  const clean = normalizeDocument(raw ?? '');
  if (clean.length !== 11) return raw?.trim() || 'Não informado';
  return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(6, 9)}-${clean.slice(9)}`;
}

export function formatCnpj(raw?: string | null): string {
  const clean = normalizeDocument(raw ?? '');
  if (clean.length !== 14) return raw?.trim() || 'A informar no cadastro institucional';
  return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}/${clean.slice(8, 12)}-${clean.slice(12)}`;
}
