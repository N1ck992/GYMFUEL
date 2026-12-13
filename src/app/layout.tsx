import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import { CookieNotice } from "@/components/cookie-notice";
import { I18nProvider } from "@/i18n/client";
import { getMessages } from "@/i18n/messages";
import { getI18n, getLocale } from "@/i18n/server";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-inter", display: "swap" });
const archivo = Archivo({ subsets: ["latin", "latin-ext"], variable: "--font-archivo", axes: ["wdth"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: "GYMFUEL CLUB", template: "%s · GYMFUEL CLUB" },
    description: t("meta.description"),
    applicationName: "GYMFUEL CLUB",
    appleWebApp: { capable: true, title: "GYMFUEL", statusBarStyle: "black-translucent" },
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = {
  themeColor: "#0B0D0F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${inter.variable} ${archivo.variable}`}>
      <body>
        <I18nProvider locale={locale} messages={getMessages(locale)}>
          {children}
          <CookieNotice />
        </I18nProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
