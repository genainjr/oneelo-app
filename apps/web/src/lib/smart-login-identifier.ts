import {
  AsYouType,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';

export type SmartIdentifierKind = 'empty' | 'email' | 'phone';

export interface SmartIdentifierState {
  kind: SmartIdentifierKind;
  displayValue: string;
  submittedIdentifier: string;
  detectedCountry: CountryCode;
}

const HAS_UNICODE_LETTER_REGEX = /\p{L}/u;
const HAS_DIGIT_REGEX = /\d/;

export function detectIdentifierKind(raw: string): SmartIdentifierKind {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'empty';
  }

  if (trimmed.includes('@') || HAS_UNICODE_LETTER_REGEX.test(trimmed)) {
    return 'email';
  }

  if (HAS_DIGIT_REGEX.test(trimmed) || trimmed.startsWith('+')) {
    return 'phone';
  }

  return 'email';
}

export function formatSmartIdentifierStep(params: {
  nextRawInput: string;
  prevDisplayValue?: string;
  prevKind?: SmartIdentifierKind;
  country: CountryCode;
}): SmartIdentifierState {
  const {
    nextRawInput,
    prevDisplayValue = '',
    prevKind = 'empty',
    country,
  } = params;

  const kind = detectIdentifierKind(nextRawInput);

  if (kind === 'empty') {
    return {
      kind: 'empty',
      displayValue: '',
      submittedIdentifier: '',
      detectedCountry: country,
    };
  }

  if (kind === 'email') {
    // Se o usuário começou digitando dígitos (que receberam máscara de telefone, ex.: "(12) 3")
    // e em seguida digitou uma letra ou "@", removemos os separadores da máscara para virar "123a" / "123@".
    const cleanedEmail =
      prevKind === 'phone'
        ? nextRawInput.replace(/[()\s-]+/g, '')
        : nextRawInput;

    return {
      kind: 'email',
      displayValue: cleanedEmail,
      submittedIdentifier: cleanedEmail.trim(),
      detectedCountry: country,
    };
  }

  const trimmed = nextRawInput.trim();

  if (trimmed.startsWith('+')) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.country) {
      return {
        kind: 'phone',
        displayValue: parsed.formatNational(),
        submittedIdentifier: parsed.number,
        detectedCountry: parsed.country,
      };
    }

    const digitsAfterPlus = trimmed.replace(/\D/g, '');
    if (!digitsAfterPlus) {
      return {
        kind: 'phone',
        displayValue: '+',
        submittedIdentifier: '',
        detectedCountry: country,
      };
    }

    const intlFormatter = new AsYouType();
    const formattedIntl = intlFormatter.input(`+${digitsAfterPlus}`);
    const e164 =
      intlFormatter.getNumberValue()?.toString() || `+${digitsAfterPlus}`;

    return {
      kind: 'phone',
      displayValue: formattedIntl,
      submittedIdentifier: e164,
      detectedCountry: intlFormatter.getCountry() ?? country,
    };
  }

  let digits = nextRawInput.replace(/\D/g, '');
  const prevDigits = prevDisplayValue.replace(/\D/g, '');

  // Evita travamento ao apagar caracteres de máscara no final (ex.: Backspace sobre ")" em "(85)")
  if (
    prevKind === 'phone' &&
    nextRawInput.length < prevDisplayValue.length &&
    digits.length > 0 &&
    digits === prevDigits
  ) {
    digits = digits.slice(0, -1);
  }

  if (!digits) {
    return {
      kind: 'empty',
      displayValue: '',
      submittedIdentifier: '',
      detectedCountry: country,
    };
  }

  const formatter = new AsYouType(country);
  const formatted = formatter.input(digits);
  const e164 =
    formatter.getNumberValue()?.toString() ||
    `+${getCountryCallingCode(country)}${digits}`;

  return {
    kind: 'phone',
    displayValue: formatted,
    submittedIdentifier: e164,
    detectedCountry: country,
  };
}

export function recomputePhoneForCountry(
  currentDisplayValue: string,
  nextCountry: CountryCode,
): SmartIdentifierState {
  const digits = currentDisplayValue.replace(/\D/g, '');
  if (!digits) {
    return {
      kind: 'empty',
      displayValue: '',
      submittedIdentifier: '',
      detectedCountry: nextCountry,
    };
  }

  const formatter = new AsYouType(nextCountry);
  const formatted = formatter.input(digits);
  const e164 =
    formatter.getNumberValue()?.toString() ||
    `+${getCountryCallingCode(nextCountry)}${digits}`;

  return {
    kind: 'phone',
    displayValue: formatted,
    submittedIdentifier: e164,
    detectedCountry: nextCountry,
  };
}
