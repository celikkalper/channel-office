export type Lang = 'tr' | 'en';

const storageKey = 'channel-office.lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch { /* storage unavailable */ }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

let current: Lang = initialLang();

export const getLang = (): Lang => current;

export function setLang(lang: Lang) {
  current = lang;
  try { localStorage.setItem(storageKey, lang); } catch { /* storage unavailable */ }
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/** Returns the value for the current language. */
export const pick = <T>(tr: T, en: T): T => (current === 'en' ? en : tr);

export const locale = () => (current === 'en' ? 'en-US' : 'tr-TR');
