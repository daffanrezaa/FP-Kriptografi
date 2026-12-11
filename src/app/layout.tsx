import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, M_PLUS_Rounded_1c, STIX_Two_Text } from "next/font/google";
import "./globals.css";

// One rounded family for every piece of UI (weight carries the hierarchy), STIX for math only,
// mono only for hex values.
const rounded = M_PLUS_Rounded_1c({ variable: "--font-rounded", subsets: ["latin"], weight: ["500", "700", "800"] });
const stix = STIX_Two_Text({ variable: "--font-stix", subsets: ["latin"], style: ["normal", "italic"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["500"] });

export const metadata: Metadata = {
  title: "Kuesioner IPD Anonim",
  description: "Kuesioner Indeks Pengajaran Dosen (IPD) yang anonim, memakai tanda tangan buta Schnorr di kurva eliptik. Final project mata kuliah Kriptografi.",
};

export const viewport: Viewport = {
  themeColor: "#8CC5EE",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${rounded.variable} ${stix.variable} ${mono.variable}`}>
      <body>
        {children}
      </body>
    </html>
  );
}
