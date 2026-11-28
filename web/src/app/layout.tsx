import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { HatchDefs } from "@/components/shared/HatchDefs";
import "./globals.css";

const display = Inter_Tight({ variable: "--font-display-face", subsets: ["latin"], weight: ["400", "500", "600"] });
const body = Inter({ variable: "--font-body-face", subsets: ["latin"], weight: ["400", "500"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Drawdown — follow the money",
  description: "Every public tender is money leaving a pot. Drawdown watches the pots and tells suppliers where to bid, and where not to.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff", colorScheme: "light" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <HatchDefs />
        {children}
      </body>
    </html>
  );
}
