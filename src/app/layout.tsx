import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { LiveSync } from "@/components/live-sync";
import { PwaRegister } from "@/components/pwa-register";
import { SiteHeader } from "@/components/site-header";
import { Toaster } from "@/components/toaster";
import { ViewerProvider } from "@/components/viewer";
import { I18nProvider } from "@/i18n/client";
import { getLocale, getMessages, getTheme } from "@/i18n/server";
import { createTranslator } from "@/i18n/translate";
import type { Actor } from "@/lib/permissions";
import { getCurrentUser } from "@/server/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Camp-Man", template: "%s · Camp-Man" },
  description: "Multi-camp worker accommodation, bed allocation and repair alert management.",
  applicationName: "Camp-Man",
  appleWebApp: { capable: true, title: "Camp-Man", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#17171c" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0d" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  const messages = getMessages();
  const t = createTranslator(messages);
  let actor: Actor | null = null;
  try {
    actor = await getCurrentUser();
  } catch {
    // Database not reachable: the page's error boundary explains what to do.
  }

  return (
    <html lang={locale} dir="ltr" data-theme={theme}>
      <body className="min-h-dvh">
        <I18nProvider locale={locale} messages={messages}>
          <ViewerProvider actor={actor}>
            <Toaster>
              {actor ? <SiteHeader theme={theme} tagline={t("app.tagline")} /> : null}
              <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">{children}</main>
              {actor ? (
                <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 pb-8 text-xs text-stone-400 sm:px-6 print:hidden">
                  <LiveSync />
                  <span>{t("app.credits")}</span>
                </footer>
              ) : null}
              <PwaRegister />
            </Toaster>
          </ViewerProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
