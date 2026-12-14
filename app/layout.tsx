import type { Metadata } from "next";
import { Geist_Mono, Poppins } from "next/font/google";
import { Providers } from "@/components/providers";
import "katex/dist/katex.min.css";
import "./globals.css";

// The Katon typeface. Latin Extended covers names such as Chókwè and Ọlá.
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Katon360 Classroom — Learning & Virtual Classroom", template: "%s · Katon360 Classroom" },
  description: "Multi-tenant learning management, school management and virtual classroom platform for Ghanaian schools.",
  appleWebApp: { capable: true, title: "Katon360 Classroom", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${poppins.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
