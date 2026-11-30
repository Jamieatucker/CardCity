import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Outfit } from "next/font/google";
import { SiteFrame } from "@/components/SiteFrame";
import { VaultProvider } from "@/components/VaultProvider";
import "./globals.css";

const display = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
});

const body = Outfit({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Card City",
  description: "Offline blackjack, Texas hold'em, and American roulette with a Vice City night palette.",
  applicationName: "Card City",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#14081f",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <VaultProvider>
          <SiteFrame>{children}</SiteFrame>
        </VaultProvider>
      </body>
    </html>
  );
}
