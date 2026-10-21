import { createTranslator } from 'next-intl';
import activeMessages from '@app-messages';

/**
 * Translator for code that runs outside React — API route handlers,
 * validators shared by client and server, starter templates, and so on.
 * Components should keep using `useTranslations` / `getTranslations`.
 *
 * The locale is fixed at build time (NEXT_PUBLIC_APP_LOCALE, see
 * src/i18n/request.ts), so this resolves one catalogue per process.
 * Unknown or unset locales fall back to English, which is also what the
 * test suite sees.
 */

type Catalogue = Record<string, unknown>;

/**
 * The locale fixed at build time (NEXT_PUBLIC_APP_LOCALE), validated
 * against the shipped catalogues, defaulting to English. Use this for
 * non-React code that needs the locale for `Intl` formatting too, so
 * numbers/dates stay consistent with the UI regardless of the host OS
 * locale (`Intl` otherwise follows the machine, which is not portable).
 */
export function getAppLocale(): string {
  const env = process.env.NEXT_PUBLIC_APP_LOCALE ?? '';
  return ['en', 'pt', 'es', 'ko'].includes(env) ? env : 'en';
}

function loadCatalogue(): { locale: string; messages: Catalogue } {
  const locale = getAppLocale();
  return { locale, messages: activeMessages as Catalogue };
}

let cached: { locale: string; messages: Catalogue } | null = null;

export type TranslateValues = Record<string, string | number | Date>;
export type Translate = (key: string, values?: TranslateValues) => string;

/**
 * Returns a `t(key, values)` bound to `namespace` (e.g. `'Api'`,
 * `'Validation.flows'`). Messages use ICU syntax like the rest of the
 * catalogue; literal WhatsApp `{{1}}` must be passed in as a value.
 */
export function getT(namespace: string): Translate {
  cached ??= loadCatalogue();
  const t = createTranslator({
    locale: cached.locale,
    messages: cached.messages,
    namespace: namespace as never,
  }) as unknown as (key: string, values?: TranslateValues) => string;
  return (key, values) => t(key, values);
}
