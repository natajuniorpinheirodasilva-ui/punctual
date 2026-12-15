import { BRAND } from "@/lib/brand"
import { SITE_URL } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import { Archivo, Caveat, Geist_Mono, Public_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { publicMessages } from "@/i18n/messages";
import { cookies } from "next/headers";
import { THEME_COOKIE, isTheme } from "@/lib/theme";
import SignupOrigin from "@/components/SignupOrigin";
import "./globals.css";
import { Toaster } from "sonner";
const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// headlines: condensed heavy, like a painted shop sign (wdth axis)
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

// handwriting, only for the entries written in the landing's appointment book
const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["500", "700"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  const locale = await getLocale();
  return {
    metadataBase: new URL(SITE_URL),
    // the landing's title carries the search terms; inner pages read "Page | Punctual"
    title: { default: t("title", { brand: BRAND }), template: `%s | ${BRAND}` },
    description: t("description"),
    openGraph: {
      type: "website",
      siteName: BRAND,
      title: t("title", { brand: BRAND }),
      description: t("description"),
      locale: locale === "pt-BR" ? "pt_BR" : "en_US",
    },
    twitter: { card: "summary_large_image" },
    // installed on an iPhone's Home Screen (the manifest covers Android and desktop). Icons come from
    // app/icon.svg and app/apple-icon.png: an `icons` field here would replace them (the favicon vanished).
    appleWebApp: { capable: true, title: BRAND, statusBarStyle: "default" },
  };
}

// browser/status bar color, matching the panel's header in each theme
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#181c27" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = publicMessages(await getMessages());
  // a theme picked by the user is rendered on the server, so the page never flashes the other one
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(saved) && saved !== "system" ? saved : undefined;

  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${publicSans.variable} ${geistMono.variable} ${archivo.variable} ${caveat.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
        <SignupOrigin />
        <Toaster richColors position="bottom-right" />
      </body>
    </html>
  );
}
