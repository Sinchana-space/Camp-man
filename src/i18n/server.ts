import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import { THEME_COOKIE } from "@/lib/auth-config";
import { DEFAULT_LOCALE, isTheme, type Locale, type Theme } from "./config";
import { en, type Messages } from "./dictionaries/en";
import { createTranslator, type TFunction } from "./translate";

export async function getLocale(): Promise<Locale> {
  return DEFAULT_LOCALE;
}

export const getTheme = cache(async (): Promise<Theme> => {
  const value = (await cookies()).get(THEME_COOKIE)?.value;
  return isTheme(value) ? value : "system";
});

export function getMessages(): Messages {
  return en;
}

/** Translator for Server Components: `const t = await getT()`. */
export async function getT(): Promise<TFunction> {
  return createTranslator(en);
}
