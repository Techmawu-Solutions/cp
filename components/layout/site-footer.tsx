import Link from "next/link";
import { cn } from "@/lib/utils";

const LINK = "hover:text-foreground hover:underline";

/** The foot of every page except the live classroom and the lesson player (spec section 50.3). */
export function SiteFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 py-5 text-sm text-muted-foreground print:hidden", className)}>
      <Link href="/privacy" className={LINK}>
        Privacy Policy
      </Link>
      <Link href="/terms" className={LINK}>
        Terms of Service
      </Link>
      <span>
        <span>Powered by</span>{" "}
        <a href="https://www.katon360.com" target="_blank" rel="noopener" className={cn(LINK, "font-semibold")} data-no-translate>
          Katon360
        </a>
      </span>
    </footer>
  );
}
