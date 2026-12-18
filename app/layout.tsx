import type { Metadata } from "next";
import { Geist_Mono, Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { Providers } from "@/components/providers";
import "katex/dist/katex.min.css";
import "./globals.css";

// Formal typefaces: a serif for headings, a sans-serif for reading. Latin Extended covers names such as Chókwè and Ọlá.
const sans = Source_Sans_3({ variable: "--font-source-sans", subsets: ["latin", "latin-ext"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Katon360 Classroom — Learning & Virtual Classroom", template: "%s · Katon360 Classroom" },
  description: "Multi-tenant learning management, school management and virtual classroom platform for Ghanaian schools.",
  appleWebApp: { capable: true, title: "Katon360 Classroom", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${serif.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
