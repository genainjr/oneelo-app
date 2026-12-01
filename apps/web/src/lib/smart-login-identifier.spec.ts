import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectIdentifierKind,
  formatSmartIdentifierStep,
  recomputePhoneForCountry,
} from './smart-login-identifier';

describe('smart-login-identifier', () => {
  it('detecta e-mail comum sem aplicar máscara de telefone', () => {
    assert.equal(detectIdentifierKind('pastor@comunidade.org.br'), 'email');

    const step = formatSmartIdentifierStep({
      nextRawInput: '  pastor@comunidade.org.br ',
      country: 'BR',
    });

    assert.equal(step.kind, 'email');
    assert.equal(step.displayValue, '  pastor@comunidade.org.br ');
    assert.equal(step.submittedIdentifier, 'pastor@comunidade.org.br');
  });

  it('formata celular brasileiro em tempo real e emite E.164 (+55)', () => {
    const step = formatSmartIdentifierStep({
      nextRawInput: '85991104343',
      country: 'BR',
    });

    assert.equal(step.kind, 'phone');
    assert.equal(step.displayValue, '(85) 99110-4343');
    assert.equal(step.submittedIdentifier, '+5585991104343');
    assert.equal(step.detectedCountry, 'BR');
  });

  it('transiciona suavemente de dígitos para e-mail quando o endereço começa com números', () => {
    const step1 = formatSmartIdentifierStep({
      nextRawInput: '123',
      country: 'BR',
    });
    assert.equal(step1.kind, 'phone');
    assert.equal(step1.displayValue, '(12) 3');

    const step2 = formatSmartIdentifierStep({
      nextRawInput: `${step1.displayValue}igreja@dominio.com`,
      prevDisplayValue: step1.displayValue,
      prevKind: step1.kind,
      country: 'BR',
    });
    assert.equal(step2.kind, 'email');
    assert.equal(step2.displayValue, '123igreja@dominio.com');
    assert.equal(step2.submittedIdentifier, '123igreja@dominio.com');
  });

  it('permite apagar com Backspace sobre parêntese de fechamento sem travar', () => {
    const step1 = formatSmartIdentifierStep({
      nextRawInput: '85',
      country: 'BR',
    });
    assert.equal(step1.displayValue, '(85)');

    // Simula Backspace apagando o ")" final -> nextRawInput vira "(85"
    const step2 = formatSmartIdentifierStep({
      nextRawInput: '(85',
      prevDisplayValue: step1.displayValue,
      prevKind: step1.kind,
      country: 'BR',
    });
    assert.equal(step2.kind, 'phone');
    assert.equal(step2.submittedIdentifier, '+558');
  });

  it('detecta automaticamente país ao colar telefone em formato internacional com +', () => {
    const step = formatSmartIdentifierStep({
      nextRawInput: '+351912345678',
      country: 'BR',
    });

    assert.equal(step.kind, 'phone');
    assert.equal(step.detectedCountry, 'PT');
    assert.equal(step.submittedIdentifier, '+351912345678');
  });

  it('recalcula E.164 ao trocar manualmente o país no seletor', () => {
    const stepBr = formatSmartIdentifierStep({
      nextRawInput: '912345678',
      country: 'BR',
    });
    const stepPt = recomputePhoneForCountry(stepBr.displayValue, 'PT');

    assert.equal(stepPt.kind, 'phone');
    assert.equal(stepPt.detectedCountry, 'PT');
    assert.equal(stepPt.submittedIdentifier, '+351912345678');
  });
});
