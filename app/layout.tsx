import type { Metadata } from "next";
import { Atkinson_Hyperlegible, IBM_Plex_Sans, Inter, Neuton } from "next/font/google";
import "./globals.css";
import { WorkspaceMemory } from '@/components/WorkspaceMemory';

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const ibmPlexSans = IBM_Plex_Sans({ subsets: ["latin"], display: "swap", variable: "--font-ibm-plex-sans" });
const atkinsonHyperlegible = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-atkinson-hyperlegible" });
const neuton = Neuton({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-neuton" });

export const metadata: Metadata = {
  title: "Becquerel | A Sharper Second Look",
  description: "AI-assisted radiology report review with targeted second looks and meaningful edits.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="refined-blue" className={`${inter.variable} ${ibmPlexSans.variable} ${atkinsonHyperlegible.variable} ${neuton.variable}`} suppressHydrationWarning>
      <body><WorkspaceMemory>{children}</WorkspaceMemory></body>
    </html>
  );
}
