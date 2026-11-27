import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import { usePreferencesStore } from '@/core/preferences/preferencesStore';

import en from './locales/en.json';

/**
 * Translations. All user-facing text lives in `locales/<lang>.json`; keys are type-checked
 * (see i18next.d.ts), so a typo in a key is a compile error. Adding a language = adding a JSON
 * file + listing it in SUPPORTED_LANGUAGES (preferences schema) and `resources` below.
 *
 * Initialised synchronously at import time (bootstrap imports this first), so the first render
 * already has text. The active language follows the user's preferences.
 */
export const resources = { en: { translation: en } } as const;

// Synchronous with initAsync: false; the returned promise carries nothing to wait for.
i18next
  .use(initReactI18next)
  .init({
    resources,
    lng: usePreferencesStore.getState().preferences.language,
    fallbackLng: 'en',
    initAsync: false,
    interpolation: { escapeValue: false }, // React Native renders text safely; no HTML escaping
    returnNull: false,
    // Re-render translated components when API string overrides replace a bundle.
    react: { bindI18nStore: 'added removed' },
  })
  .catch(() => undefined);

usePreferencesStore.subscribe((state, previous) => {
  if (state.preferences.language !== previous.preferences.language) {
    i18next.changeLanguage(state.preferences.language).catch(() => undefined);
  }
});

type Bundle = { [key: string]: string | Bundle };
const UNSAFE_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor']);
let appliedOverrides = '';
/** i18next mutates the bundles it holds, so overrides always start from this untouched copy. */
const PRISTINE = JSON.parse(JSON.stringify(resources)) as Record<string, { translation: Bundle }>;

/** Sets a dotted key in a nested bundle. Only replaces strings/creates new leaves; never an object. */
function isPlainBranch(value: unknown): value is Bundle {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

/**
 * Sets a dotted key in a nested bundle. Only OWN properties are followed or created: inherited ones
 * (`hasOwnProperty`, `toString`, …) are never walked into, so a key like `hasOwnProperty.call` can't
 * replace a built-in method (found in the Phase 8 security review: it crashed the app on every
 * launch via the cached config). Only replaces strings or creates new leaves; never a whole section.
 */
function setLeaf(bundle: Bundle, key: string, value: string): boolean {
  const segments = key.split('.');
  if (segments.some(segment => !segment || UNSAFE_SEGMENTS.has(segment))) return false;
  let node: Bundle = bundle;
  for (const segment of segments.slice(0, -1)) {
    if (!Object.hasOwn(node, segment)) {
      node[segment] = {};
    } else if (!isPlainBranch(node[segment])) {
      return false; // a string (or anything odd) can't become a branch
    }
    node = node[segment] as Bundle;
  }
  const leaf = segments[segments.length - 1]!;
  if (Object.hasOwn(node, leaf) && typeof node[leaf] !== 'string') return false; // never a section
  Object.defineProperty(node, leaf, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return true;
}

/**
 * UI copy from the app-config API (`strings`: language → flat key → text), layered over the
 * bundled translations. Calling it again with different overrides starts from the bundled text, so
 * removed overrides disappear. Interpolation (`{{name}}`) works as usual; text is never HTML.
 */
export function applyStringOverrides(overrides: Record<string, Record<string, string>>): void {
  const signature = JSON.stringify(overrides);
  if (signature === appliedOverrides) return;
  appliedOverrides = signature;
  const languages = new Set([...Object.keys(PRISTINE), ...Object.keys(overrides)]);
  for (const language of languages) {
    const base = PRISTINE[language]?.translation ?? {};
    const merged = JSON.parse(JSON.stringify(base)) as Bundle;
    for (const [key, value] of Object.entries(overrides[language] ?? {})) {
      setLeaf(merged, key, value);
    }
    i18next.removeResourceBundle(language, 'translation');
    i18next.addResourceBundle(language, 'translation', merged, false, true);
  }
}

/**
 * Translation for a key that comes from data (config labels): typed keys can't be checked at compile
 * time here, so a missing key shows `fallback` instead of the raw key.
 */
export function translateDynamic(key: string, fallback = ''): string {
  return i18next.exists(key) ? String(i18next.t(key as never)) : fallback;
}

/** For non-React code (error mapping, prompts). Components use `useTranslation()`. */
export const t = i18next.t.bind(i18next);
export default i18next;
