import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", axes: ["wdth"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "GYMFUEL CLUB", template: "%s · GYMFUEL CLUB" },
  description: "Train. Scan. Reward. Check in at partner gyms and fitness bars and unlock free products.",
  applicationName: "GYMFUEL CLUB",
  appleWebApp: { capable: true, title: "GYMFUEL", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0B0D0F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${archivo.variable}`}>
      <body>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
