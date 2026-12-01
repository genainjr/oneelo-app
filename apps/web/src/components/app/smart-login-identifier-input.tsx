'use client';

import { useMemo, useState } from 'react';
import { useLocale } from 'next-intl';
import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from 'libphonenumber-js';
import { ChevronDown, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatSmartIdentifierStep,
  recomputePhoneForCountry,
  type SmartIdentifierKind,
} from '@/lib/smart-login-identifier';

const LOCALE_COUNTRY: Record<string, CountryCode> = {
  'pt-BR': 'BR',
  'pt-PT': 'PT',
  'en-US': 'US',
};

function getFlag(country: CountryCode) {
  return country
    .split('')
    .map((character) => String.fromCodePoint(character.charCodeAt(0) + 127397))
    .join('');
}

export interface SmartLoginIdentifierInputProps {
  id: string;
  label: string;
  countryLabel: string;
  placeholder: string;
  onChange: (submittedIdentifier: string) => void;
  disabled?: boolean;
  required?: boolean;
  variant?: 'light' | 'site-dark';
}

export function SmartLoginIdentifierInput({
  id,
  label,
  countryLabel,
  placeholder,
  onChange,
  disabled = false,
  required = false,
  variant = 'light',
}: SmartLoginIdentifierInputProps) {
  const locale = useLocale();
  const defaultCountry = LOCALE_COUNTRY[locale] ?? 'BR';

  const [country, setCountry] = useState<CountryCode>(defaultCountry);
  const [displayValue, setDisplayValue] = useState('');
  const [kind, setKind] = useState<SmartIdentifierKind>('empty');

  const countries = useMemo(() => {
    const displayNames = new Intl.DisplayNames([locale], { type: 'region' });

    return getCountries()
      .map((countryCode) => ({
        code: countryCode,
        name: displayNames.of(countryCode) ?? countryCode,
        callingCode: getCountryCallingCode(countryCode),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, locale));
  }, [locale]);

  function handleInputChange(rawValue: string) {
    const next = formatSmartIdentifierStep({
      nextRawInput: rawValue,
      prevDisplayValue: displayValue,
      prevKind: kind,
      country,
    });

    setKind(next.kind);
    setDisplayValue(next.displayValue);
    if (next.detectedCountry !== country) {
      setCountry(next.detectedCountry);
    }
    onChange(next.submittedIdentifier);
  }

  function handleCountryChange(nextCountry: CountryCode) {
    const next = recomputePhoneForCountry(displayValue, nextCountry);
    setCountry(nextCountry);
    setKind(next.kind);
    setDisplayValue(next.displayValue);
    onChange(next.submittedIdentifier);
  }

  const isDark = variant === 'site-dark';
  const showPhoneCountry = kind === 'phone';
  const callingCode = getCountryCallingCode(country);

  return (
    <div>
      <label
        htmlFor={id}
        className={
          isDark
            ? 'mb-1.5 block text-sm font-medium text-zinc-300'
            : 'mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700'
        }
      >
        {label}
      </label>

      <div
        className={cn(
          'flex min-w-0 items-stretch rounded-xl border transition focus-within:ring-2',
          isDark
            ? 'border-zinc-800 bg-zinc-900/90 text-white focus-within:border-[var(--site-accent-ring)] focus-within:ring-[var(--site-accent-border)]'
            : 'border-slate-200 bg-slate-50/70 text-slate-900 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-blue-600/15',
        )}
      >
        {showPhoneCountry ? (
          <div
            className={cn(
              'relative flex shrink-0 items-center border-r',
              isDark ? 'border-zinc-800' : 'border-slate-200/90',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none inline-flex items-center gap-1 pl-3 pr-6 text-xs font-semibold',
                isDark ? 'text-zinc-200' : 'text-slate-700',
              )}
            >
              <span>{getFlag(country)}</span>
              <span>+{callingCode}</span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute right-1.5 h-3.5 w-3.5',
                isDark ? 'text-zinc-400' : 'text-slate-400',
              )}
            />
            <select
              aria-label={countryLabel}
              suppressHydrationWarning
              value={country}
              onChange={(event) =>
                handleCountryChange(event.target.value as CountryCode)
              }
              disabled={disabled}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            >
              {countries.map((option) => (
                <option
                  key={option.code}
                  value={option.code}
                  suppressHydrationWarning
                  className="bg-white text-gray-900"
                >
                  {getFlag(option.code)} {option.name} (+{option.callingCode})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none flex items-center pl-3.5 pr-1',
              isDark ? 'text-zinc-500' : 'text-slate-400',
            )}
          >
            <Mail className="h-4 w-4" />
          </span>
        )}

        <input
          id={id}
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          inputMode={kind === 'phone' ? 'tel' : 'email'}
          required={required}
          disabled={disabled}
          value={displayValue}
          onChange={(event) => handleInputChange(event.target.value)}
          placeholder={placeholder}
          className={cn(
            'min-w-0 flex-1 bg-transparent py-2.5 pr-4 text-sm focus:outline-none disabled:opacity-50',
            showPhoneCountry ? 'pl-3' : 'pl-2',
            isDark ? 'text-white placeholder-zinc-500' : 'text-slate-900 placeholder-slate-400',
          )}
        />
      </div>
    </div>
  );
}
