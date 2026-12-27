"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Copy, Gauge, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { IncomingQuality, OutgoingQuality } from "@/lib/live/quality";
import { healthOf, type Health, type SentLayer } from "@/lib/live/stats";
import type { Diagnostics, LiveKitRoom } from "@/lib/live/use-livekit-room";
import { cn } from "@/lib/utils";

/**
 * Video quality in the room (spec section 32, "Video quality and slow connections"): what this
 * person sends and receives, kept in this browser, and what their connection is doing now.
 */
const SEND: { value: OutgoingQuality; label: string; hint: string; host?: boolean }[] = [
  { value: "auto", label: "Automatic", hint: "Fits your device and connection" },
  { value: "saver", label: "Data saver", hint: "Smallest picture, least data" },
  { value: "standard", label: "Standard", hint: "Clear, for most connections" },
  { value: "hd", label: "HD", hint: "Needs a good connection" },
  { value: "fullhd", label: "Full HD", hint: "Only for a fast computer and connection", host: true },
];
const RECEIVE: { value: IncomingQuality; label: string; hint: string }[] = [
  { value: "auto", label: "Automatic", hint: "Fits your screen and connection" },
  { value: "saver", label: "Data saver", hint: "The teacher and shared screens, small" },
  { value: "standard", label: "Standard", hint: "Medium main video, small tiles" },
  { value: "hd", label: "HD", hint: "The best picture everyone sends" },
  { value: "audio", label: "Audio only", hint: "No video at all, least data" },
];

function Options<V extends string>({ legend, name, options, value, onChange }: { legend: string; name: string; options: { value: V; label: string; hint: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className={cn("flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm has-focus-visible:ring-2 has-focus-visible:ring-primary/40", value === o.value ? "border-primary bg-primary/5" : "hover:bg-muted")}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-0.5 accent-primary" />
            <span>
              <span className="block font-medium">{o.label}</span>
              <span className="block text-xs text-muted-foreground">{o.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const HEALTH: Record<Health, { label: string; className: string }> = {
  good: { label: "Good", className: "text-emerald-700 dark:text-emerald-400" },
  fair: { label: "Fair", className: "text-amber-700 dark:text-amber-400" },
  poor: { label: "Poor", className: "text-red-700 dark:text-red-400" },
};
const LIMIT: Record<string, string> = { cpu: "held back by this device", bandwidth: "held back by the connection" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 border-t py-1.5 text-sm first:border-t-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">{children}</dd>
    </div>
  );
}

const Layers = ({ layers }: { layers: SentLayer[] }) => (
  <>
    {layers.map((l) => (
      <span key={l.layer} className="block">
        <span data-no-translate>{`${l.width}×${l.height} · ${l.fps} fps · ${l.kbps} kbps`}</span>
        {LIMIT[l.limitedBy] && <span className="text-amber-700 dark:text-amber-400"> ({LIMIT[l.limitedBy]})</span>}
      </span>
    ))}
  </>
);

function Details({ d }: { d: Diagnostics }) {
  const worst = d.incoming.reduce((a, v) => ({ lossPct: Math.max(a.lossPct, v.lossPct), jitterMs: Math.max(a.jitterMs, v.jitterMs) }), { lossPct: 0, jitterMs: 0 });
  const health = HEALTH[healthOf({ ...worst, rttMs: d.link?.rttMs })];
  return (
    <dl className="rounded-lg border px-3 py-1">
      <Row label="Connection">
        <span className={cn("font-medium", health.className)}>{health.label}</span>
      </Row>
      {d.link && (
        <Row label="Delay to the video service">
          <span data-no-translate>{d.link.rttMs === null ? "–" : `${d.link.rttMs} ms`}</span>
        </Row>
      )}
      {d.link && d.link.transport !== "udp" && d.link.transport !== "unknown" && <Row label="Network">Your network blocks the fastest route for video (UDP), so video may stall more often.</Row>}
      {d.incoming.length > 0 && (
        <Row label="Lost on the way">
          <span data-no-translate>{`${worst.lossPct}%`}</span>
        </Row>
      )}
      {d.capture && (
        <Row label="Your camera">
          <span data-no-translate>{`${d.capture.width}×${d.capture.height} · ${d.capture.fps} fps`}</span>
        </Row>
      )}
      {d.camera.length > 0 && (
        <Row label="Your video, as sent">
          <Layers layers={d.camera} />
        </Row>
      )}
      {d.screen.length > 0 && (
        <Row label="Your screen, as sent">
          <Layers layers={d.screen} />
        </Row>
      )}
      {d.background && (
        <Row label="Background effect">
          <span data-no-translate>{`${d.background.frameMs} ms · ${d.background.fps} fps`}</span>
        </Row>
      )}
      {d.incoming.slice(0, 6).map((v, i) => (
        <Row key={i} label={v.screen ? "Shared screen, as received" : v.who === "teacher" ? "Teacher's video, as received" : "Student's video, as received"}>
          <span data-no-translate>{`${v.width}×${v.height} · ${v.fps} fps · ${v.kbps} kbps`}</span>
        </Row>
      ))}
    </dl>
  );
}

export function VideoSettings({ room, host, onClose }: { room: LiveKitRoom; host: boolean; onClose: () => void }) {
  const [details, setDetails] = useState<Diagnostics | null>(null);
  const [checking, setChecking] = useState(false);
  const observer = room.me?.role === "observer";
  const check = async () => {
    setChecking(true);
    try {
      setDetails(await room.diagnose());
    } catch {
      toast.error("The connection couldn't be checked. Try again.");
    } finally {
      setChecking(false);
    }
  };
  const copy = () =>
    navigator.clipboard.writeText(JSON.stringify(details, null, 2)).then(
      () => toast.success("Details copied. They hold no names."),
      () => toast.error("The details couldn't be copied."),
    );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Video quality</DialogTitle>
          <DialogDescription>Lower quality uses less data. Your choice is kept on this device. Sound always comes first.</DialogDescription>
        </DialogHeader>
        {!observer && <Options legend="The video you send" name="send" options={SEND.filter((o) => host || !o.host)} value={room.quality.outgoing} onChange={(outgoing) => void room.setQuality({ ...room.quality, outgoing })} />}
        <Options legend="The video you receive" name="receive" options={RECEIVE} value={room.quality.incoming} onChange={(incoming) => void room.setQuality({ ...room.quality, incoming })} />
        <section className="space-y-2">
          <h3 className="text-sm font-medium">Connection details</h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={checking} onClick={() => void check()}>
              {checking ? <Loader2 className="animate-spin" /> : <Gauge />} {details ? "Check again" : "Check my connection"}
            </Button>
            {details && (
              <Button size="sm" variant="outline" onClick={() => void copy()}>
                <Copy /> Copy details for support
              </Button>
            )}
          </div>
          {details && <Details d={details} />}
        </section>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
