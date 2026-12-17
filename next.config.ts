import type { NextConfig } from "next";

/**
 * One codebase, two deployments (README, "Deploy"): Vercel builds it as
 * usual, and the VPS build sets NEXT_OUTPUT=standalone so `next build`
 * also writes a self-contained Node server (.next/standalone) that runs
 * without node_modules. NEXT_DIST_DIR lets a local check build somewhere
 * other than .next, so it doesn't disturb a running dev server.
 */
const nextConfig: NextConfig = {
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
