import english from './en.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templates = Object.entries(english).filter(([key]) => /\{\d+\}/.test(key)).map(([key, value]) => {
  const slots = [...key.matchAll(/\{(\d+)\}/g)].map((match) => match[1]);
  return { expression: new RegExp(`^${key.split(/\{\d+\}/).map(escapeRegex).join('([\\s\\S]*?)')}$`), value, slots };
});

// Only call this for interface copy. Customer text and stored enum values stay original.
export function translate(value, language = 'vi') {
  if (language !== 'en' || typeof value !== 'string' || !value.trim()) return value;
  const key = value.trim();
  const leading = value.match(/^\s*/)[0], trailing = value.match(/\s*$/)[0];
  if (Object.hasOwn(english, key)) return leading + english[key] + trailing;
  for (const template of templates) {
    const match = key.match(template.expression);
    if (match) {
      const slots = Object.fromEntries(template.slots.map((slot, index) => [slot, translate(match[index + 1], language)]));
      return leading + template.value.replace(/\{(\d+)\}/g, (_, slot) => slots[slot]) + trailing;
    }
  }
  if (key.includes(' · ')) return leading + key.split(' · ').map((part) => translate(part, language)).join(' · ') + trailing;
  return value;
}

export const LANGUAGE_KEY = 'feedback_ui_language';
export const localeFor = (language) => language === 'en' ? 'en-US' : 'vi-VN';

export function readLanguage(storage) {
  try { return storage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'vi'; }
  catch { return 'vi'; }
}
