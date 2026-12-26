import { CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/common/logo";
import { LanguageSwitcher } from "@/components/common/language-switcher";
import { SiteFooter } from "@/components/layout/site-footer";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-katon-navy p-10 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <div className="absolute -top-24 -right-24 size-96 rounded-full border border-white/15" />
        <div className="absolute -top-10 -right-10 size-68 rounded-full border border-white/10" />
        <div className="absolute -bottom-32 -left-16 size-80 rounded-full border border-white/10" />
        <Logo className="relative w-80" />
        <div className="relative mt-auto max-w-lg">
          <h2 className="text-3xl leading-tight font-semibold">One platform for every school — from the classroom to the national dashboard.</h2>
          <ul className="mt-8 space-y-3 text-white/90">
            {[
              "Academic sessions, programmes, classes and subjects",
              "Courses, lessons, assignments, quizzes and gradebooks",
              "Live virtual classrooms with recordings and attendance",
              "School, district, regional and national analytics",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-katon-sky" />
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-10 text-sm text-white/70">Built for schools in any country, each with its own regions, school codes and school year.</p>
        </div>
      </div>
      <div className="relative flex flex-col p-6 pb-0 sm:p-10 sm:pb-0">
        <LanguageSwitcher className="absolute top-4 right-4" />
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full min-w-0 max-w-md">
            <Logo className="mb-8 w-64 lg:hidden" />
            {children}
          </div>
        </div>
        <SiteFooter className="mt-6" />
      </div>
    </div>
  );
}
