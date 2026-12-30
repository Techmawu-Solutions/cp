/**
 * Word files can carry whole web pages ("altChunk") and links that run code. docx-preview shows the pages
 * in a frame on this app's own address, where their code could act as whoever opened the file. Every
 * element it makes goes through here first: the page still shows, but nothing in it runs, and only
 * ordinary links stay links.
 */
export function restrictElement(node: Node): void {
  const el = node as Partial<HTMLIFrameElement & HTMLAnchorElement> & Node;
  const tag = el.nodeName.toLowerCase();
  if (tag === "iframe") el.setAttribute?.("sandbox", "");
  if (tag === "a" && el.hasAttribute?.("href")) {
    if (!isSafeLink(el.getAttribute?.("href") ?? "")) return el.removeAttribute?.("href");
    if (/^\s*https?:/i.test(el.getAttribute?.("href") ?? "")) {
      el.setAttribute?.("target", "_blank");
      el.setAttribute?.("rel", "noopener noreferrer");
    }
  }
}

/** Web and email addresses, and places in the same document. */
export function isSafeLink(href: string): boolean {
  // Browsers skip spaces and control characters in "java\nscript:".
  const plain = [...href].filter((c) => c > " ").join("");
  return /^(https?:|mailto:)/i.test(plain) || plain === "" || plain.startsWith("#");
}
