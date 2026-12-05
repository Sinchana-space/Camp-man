import type { MessageKey, Messages } from "./dictionaries/en";

export type TranslateVars = Record<string, string | number>;
export type TFunction = (key: MessageKey, vars?: TranslateVars) => string;

/** Looks up `key` and fills `{placeholders}`. Falls back to the key itself. */
export function createTranslator(messages: Messages): TFunction {
  return (key, vars) => {
    const template = messages[key] ?? key;
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (match: string, name: string) => (name in vars ? String(vars[name]) : match));
  };
}
