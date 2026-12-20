import type { Metadata } from "next";
import { Inter, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./flashpoint.css";

// Same families as flashpoint.ai: Newsreader for headlines, Inter for text, Plus Jakarta Sans for buttons.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: "Local Check: what reviews say vs what locals are missing",
  description: "Pick a kind of place and an area. See what Google Maps reviews talk about for free, then ask people nearby what is missing.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable} ${jakarta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
