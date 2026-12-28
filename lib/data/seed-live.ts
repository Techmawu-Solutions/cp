import type { DB } from "@/lib/data/seed";
import { emptyDb } from "@/lib/data/empty-db";

/**
 * Stands in for lib/data/seed.ts in a build that runs on the platform's
 * server (next.config.ts swaps them): the demo's schools and people are never
 * shown there, so nobody should have to download them. Same names as seed.ts.
 */

/** Its own number, so a browser that still keeps the full demo data from an earlier build drops it. */
export const DB_VERSION = 100_001;

/** No demo accounts here, so no demo password either. */
export const DEMO_PASSWORD = "";

export const createSeed = (now = new Date()): DB => emptyDb(DB_VERSION, now);
