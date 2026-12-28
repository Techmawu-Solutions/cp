import type { NextConfig } from "next";

/**
 * One codebase, two deployments (README, "Deploy"): Vercel builds it as
 * usual, and the VPS build sets NEXT_OUTPUT=standalone so `next build`
 * also writes a self-contained Node server (.next/standalone) that runs
 * without node_modules. NEXT_DIST_DIR lets a local check build somewhere
 * other than .next, so it doesn't disturb a running dev server.
 */
const api = process.env.NEXT_PUBLIC_DATA_SOURCE === "api" ? (process.env.NEXT_PUBLIC_API_URL || "https://classapi.techmawu.com").replace(/\/+$/, "") : undefined;

/**
 * On the API only; the demo's answers stay as they were. No other site may
 * show this one inside its own page (clickjacking), and browsers must not
 * guess a file's type. 'self', not 'none': the SCORM player frames packages
 * from this address. What our pages may load isn't limited here: that needs a
 * full Content-Security-Policy.
 */
const guards = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
];

/** The demo's schools and people stay out of what a live visitor downloads. */
const withoutDemoData = { turbopack: { resolveAlias: { "@/lib/data/seed": "./lib/data/seed-live.ts" } } };

const nextConfig: NextConfig = {
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // On the API only (cp spec section 26.2): a SCORM package finds its run-time
  // through window.parent, so its files must load from this origin. The API
  // serves them behind a signed path; the demo serves them from the browser.
  ...(api ? withoutDemoData : {}),
  ...(api ? { rewrites: async () => [{ source: "/scorm-files/:path*", destination: `${api}/api/scorm-files/:path*` }], poweredByHeader: false, headers: async () => [{ source: "/:path*", headers: guards }] } : {}),
};

export default nextConfig;
