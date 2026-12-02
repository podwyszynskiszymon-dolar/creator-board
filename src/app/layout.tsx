import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { CSPProvider } from "@base-ui/react/csp-provider";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";

import { I18nProvider } from "@/i18n/client";
import { getLocale } from "@/i18n/server";
import { parseThemeCookie, THEME_COOKIE } from "@/lib/theme";

import "./globals.css";

// next/font downloads these fonts at build time and serves them from our own
// domain, so no request goes to Google when someone opens the app (privacy).
// Inter is a variable font: one file covers every weight (Next.js docs: "Fonts").
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "kanbanOS",
  description: "A personal kanban for game, video and music projects, with Claude via MCP.",
  // Private app: ask search engines not to index it.
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Render every page per request so the CSP nonce from src/proxy.ts applies.
  await connection();

  // Appearance from the theme cookie (see src/lib/theme.ts); invalid values
  // fall back to "system" + neutral, so the cookie can never inject markup.
  const theme = parseThemeCookie((await cookies()).get(THEME_COOKIE)?.value);
  // Set by src/proxy.ts for this request.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // The language: a choice in Settings (cookie), otherwise the browser's (src/i18n/locales.ts).
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      data-theme={theme.mode}
      data-accent={theme.accent}
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Gives Base UI components the per-request nonce for any inline <style>/<script>. */}
        <CSPProvider nonce={nonce}>
          <I18nProvider locale={locale}>{children}</I18nProvider>
        </CSPProvider>
      </body>
    </html>
  );
}
