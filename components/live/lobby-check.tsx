"use client";

import { useState } from "react";
import { CircleCheck, Gauge, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lobbyVerdict, type Health } from "@/lib/live/stats";

/**
 * A check of the camera and connection before class (spec section 32, "Video quality and slow
 * connections"). It times a few small downloads from this site. It doesn't join the video room:
 * that would count as attending.
 */
const FILE = "/icon-512.png";

async function measure(): Promise<{ latencyMs: number | null; downKbps: number | null }> {
  const get = async (path: string, method: "HEAD" | "GET") => {
    const began = performance.now();
    const res = await fetch(`${path}?check=${Date.now()}-${Math.random()}`, { method, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(String(res.status));
    const size = method === "GET" ? (await res.arrayBuffer()).byteLength : 0;
    return { ms: performance.now() - began, size };
  };
  try {
    await get(FILE, "HEAD"); // opens the connection, so the next ones time only the trip
    const trips = [await get(FILE, "HEAD"), await get(FILE, "HEAD"), await get(FILE, "HEAD")].map((t) => t.ms).sort((a, b) => a - b);
    const latencyMs = Math.round(trips[1]!);
    const down = await get(FILE, "GET");
    return { latencyMs, downKbps: Math.round((down.size * 8) / Math.max(1, down.ms - latencyMs)) };
  } catch {
    return { latencyMs: null, downKbps: null };
  }
}

const SAYS: Record<Health, string> = {
  good: "Your connection looks good for video.",
  fair: "Your connection should carry the class. If video stalls, choose Data saver under Video quality in the class.",
  poor: "Your connection is slow. Join with your camera off, and choose Data saver or Audio only under Video quality in the class.",
};

export function LobbyCheck({ stream }: { stream: MediaStream | null }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ health: Health | null; camera: { width: number; height: number } | null } | null>(null);
  const run = async () => {
    setBusy(true);
    const s = stream?.getVideoTracks()[0]?.getSettings();
    const m = await measure();
    setResult({ health: lobbyVerdict(m), camera: s?.width && s.height ? { width: s.width, height: s.height } : null });
    setBusy(false);
  };
  const good = result?.health === "good";
  return (
    <div className="space-y-2 text-center">
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void run()}>
        {busy ? <Loader2 className="animate-spin" /> : <Gauge />} Check my camera and connection
      </Button>
      {result && (
        <div role="status" className="mx-auto max-w-md space-y-1 text-sm">
          <p className={good ? "text-emerald-300" : "text-amber-200"}>
            {good ? <CircleCheck className="mr-1 inline size-4" /> : <TriangleAlert className="mr-1 inline size-4" />}
            {result.health ? SAYS[result.health] : "The connection couldn't be checked. Try again."}
          </p>
          {result.camera && <p className="text-slate-400">{result.camera.height < 360 ? "Your camera gives a small picture, so your video may look blurry." : "Your camera is working."}</p>}
        </div>
      )}
    </div>
  );
}
