import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { SiteFooter } from "@/components/layout/site-footer";

/** The public check page (spec section 38.5): anyone may open it, without signing in. */
export default function CheckLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <Link href="/check" aria-label="Check a document">
            <Logo className="w-44" />
          </Link>
          <LanguageSwitcher className="ms-auto" />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
      <SiteFooter />
    </div>
  );
}
