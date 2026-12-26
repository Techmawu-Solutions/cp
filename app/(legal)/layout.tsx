import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { SiteFooter } from "@/components/layout/site-footer";

/** The Privacy Policy and Terms of Service (spec section 50.3): anyone may open them, without signing in. */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <Link href="/" aria-label="Katon360 Classroom">
            <Logo className="w-44" />
          </Link>
          <LanguageSwitcher className="ms-auto" />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
      <SiteFooter className="border-t" />
    </div>
  );
}
