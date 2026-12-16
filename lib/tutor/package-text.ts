/**
 * The words in a SCORM package's pages, for Katon AI Tutor (spec section 30.3).
 *
 * Packages often draw their pages with JavaScript, so the tutor reads two things
 * from each HTML file: the page's own text, and the strings in its scripts that
 * are written as HTML (slides such as "<h2>Input devices</h2><p>…</p>"). Other
 * script data is never read, so an answer key a package keeps in its code (an
 * option index, a correct value) can't reach the tutor.
 */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…" };

const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

/** HTML to the tutor's lesson markup: "## " headings, "- " bullets, paragraphs. */
export function htmlToLessonText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<h[1-3]\b[^>]*>/gi, "\n\n## ")
      .replace(/<\/h[1-6]>/gi, "\n\n")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/section|\/article|\/blockquote)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/[ \t\f\v\r]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

const MARKUP = /<(h[1-6]|p|li|ul|ol|strong|em|b|i|div|span|br|table|td|th|blockquote)\b/i;

/** Strings in a script that are written as HTML: page content, not data. */
export function htmlStringsIn(script: string): string[] {
  const out: string[] = [];
  for (const m of script.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? "";
    if (!MARKUP.test(raw)) continue;
    let text = raw;
    try {
      text = m[1] !== undefined ? (JSON.parse(`"${raw}"`) as string) : raw.replace(/\\(['"`\\])/g, "$1").replace(/\\n/g, "\n");
    } catch {
      // Not valid JSON escaping: use it as written.
    }
    out.push(text);
  }
  return out;
}

/** One HTML file's readable text: its page plus its HTML-like script strings. */
export function pageText(html: string): string {
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1] ?? "");
  const parts = [htmlToLessonText(html), ...scripts.flatMap(htmlStringsIn).map(htmlToLessonText)];
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");
}

/** The most text the tutor takes from one package. */
export const PACKAGE_TEXT_LIMIT = 40_000;

/**
 * The package's text: each SCO's launch page first, under its title, then any
 * other HTML pages it holds.
 */
export function packageText(files: Record<string, Uint8Array>, scos: { title: string; href: string; isAsset?: boolean }[]): string {
  const decoder = new TextDecoder();
  const seen = new Set<string>();
  const parts: string[] = [];
  const read = (path: string, title?: string) => {
    if (seen.has(path) || !files[path]) return;
    seen.add(path);
    const text = pageText(decoder.decode(files[path]));
    if (text) parts.push(title ? `## ${title}\n\n${text}` : text);
  };
  for (const sco of scos) if (!sco.isAsset) read(decodeURIComponent(sco.href.split(/[?#]/)[0]!), sco.title);
  for (const path of Object.keys(files).sort()) if (/\.x?html?$/i.test(path)) read(path);
  const all = parts.join("\n\n");
  return all.length > PACKAGE_TEXT_LIMIT ? all.slice(0, PACKAGE_TEXT_LIMIT) : all;
}
