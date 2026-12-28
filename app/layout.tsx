import type { Metadata } from "next";
import { fontVariables } from "@/lib/fonts";
import { Providers } from "@/components/providers";
import { earlyStartScript } from "@/lib/api/early-start";
import { API_MODE } from "@/lib/api/mode";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Katon360 Classroom — Learning & Virtual Classroom", template: "%s · Katon360 Classroom" },
  description: "Multi-tenant learning management, school management and virtual classroom platform for Ghanaian schools.",
  appleWebApp: { capable: true, title: "Katon360 Classroom", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fontVariables} h-full antialiased`}>
      <body className="min-h-full">
        {API_MODE && <script dangerouslySetInnerHTML={{ __html: earlyStartScript(process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_API_URL_BY_HOST) }} />}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
