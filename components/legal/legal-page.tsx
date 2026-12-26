"use client";

import { LEGAL_EMAIL, LEGAL_UPDATED, type LegalBlock } from "@/lib/legal";
import { fmtDateLong } from "@/lib/helpers";
import { usePlatformInfo } from "@/lib/sources/platform";

/** The Privacy Policy or the Terms of Service (spec section 50.3). */
export function LegalPage({ title, blocks }: { title: string; blocks: LegalBlock[] }) {
  const email = usePlatformInfo().supportEmail || LEGAL_EMAIL;
  return (
    <article className="space-y-4 leading-relaxed">
      <header className="mb-6">
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{`Last updated ${fmtDateLong(LEGAL_UPDATED)}`}</p>
      </header>
      {groups(blocks).map((g, i) =>
        Array.isArray(g) ? (
          <ul key={i} className="list-disc space-y-2 ps-6">
            {g.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : "h" in g ? (
          <h2 key={i} className="pt-4 text-xl font-semibold">
            {g.h}
          </h2>
        ) : (
          <p key={i}>{g.p}</p>
        ),
      )}
      <h2 className="pt-4 text-xl font-semibold">Contact us</h2>
      <p>
        <span>Questions about this page? Write to</span>{" "}
        <a href={`mailto:${email}`} className="text-primary underline" data-no-translate>
          {email}
        </a>
      </p>
    </article>
  );
}

/** List points that follow each other, put together as one list. */
function groups(blocks: LegalBlock[]) {
  const out: (string[] | { h: string } | { p: string })[] = [];
  for (const b of blocks) {
    const last = out.at(-1);
    if (!("li" in b)) out.push(b);
    else if (Array.isArray(last)) last.push(b.li);
    else out.push([b.li]);
  }
  return out;
}
