"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CheckCircle2, Circle, CircleDot, Loader2, Maximize, Minimize, Package, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "@/lib/session";
import { createScormRuntime, type RuntimeSummary } from "@/lib/scorm/runtime";
import { useScormPlayer, type ScormSaved } from "@/lib/sources/scorm";
import type { ContentItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const fmtTime = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

type ApiWindow = Window & { API?: unknown; API_1484_11?: unknown };

/**
 * Plays a SCORM 1.2 / 2004 package inside the platform (spec section 26.2). The
 * package runs in a same-origin frame and finds the run-time API on this
 * window; students' progress, score, time and resume point are saved. Staff
 * open it in "browse" mode, which records nothing; in a closed academic session
 * students get SCORM's "review" mode, which records nothing either (spec section 6.5).
 */
export function ScormPlayer({ item }: { item: ContentItem }) {
  const src = useScormPlayer(item);
  const me = useCurrentUser();
  const isLearner = src.mode !== "browse";
  const mine = src.attempts;
  const scos = src.scos;
  const [scoId, setScoId] = useState<string | null>(null);
  const [live, setLive] = useState<RuntimeSummary | null>(null);
  const [launch, setLaunch] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const frameWrap = useRef<HTMLDivElement>(null);
  // The first lesson not yet completed, until the learner picks one.
  const sco = scos.find((s) => s.id === scoId) ?? scos.find((s) => !mine.some((a) => a.scoId === s.id && a.completion === "completed")) ?? scos[0];
  // Kept once chosen, so finishing the lesson doesn't move the player on by itself.
  if (scoId === null && sco && src.state === "ready") setScoId(sco.id);
  const ready = src.state === "ready" && !!sco;

  const commit = useEffectEvent((cmi: Record<string, string>, summary: RuntimeSummary, finished: boolean, id: string) => {
    setLive(summary);
    src.save(id, cmi, summary, finished);
  });
  // Assets make no API calls: opening one counts as completing it.
  const assetOpened = () => {
    if (!sco?.isAsset) return;
    const summary: RuntimeSummary = { completion: "completed", success: "unknown", totalSeconds: 0, exit: "" };
    setLive(summary);
    src.save(sco.id, {}, summary, true);
  };
  const idx = sco ? scos.findIndex((x) => x.id === sco.id) : -1;
  const navigate = useEffectEvent((req: string) => {
    const target = req.match(/^\{target=([^}]+)\}(choice|jump)$/)?.[1];
    const next = req === "continue" ? scos[idx + 1] : req === "previous" ? scos[idx - 1] : target ? scos.find((x) => x.id === target) : undefined;
    if (next) {
      setLive(null);
      setScoId(next.id);
    }
  });
  const previousCmi = useEffectEvent((id: string) => mine.find((a) => a.scoId === id)?.cmi);
  const learnerId = src.learner.id;
  const learnerName = src.learner.name;

  // A fresh run-time for each launch of a SCO, installed before the frame loads.
  useEffect(() => {
    if (!ready || !sco || !me) return;
    const w = window as ApiWindow;
    const runtime = createScormRuntime({
      version: src.version,
      sco,
      learnerId,
      learnerName,
      mode: src.mode,
      previous: previousCmi(sco.id),
      onCommit: (cmi, summary, finished) => commit(cmi, summary, finished, sco.id),
      navigation: { hasNext: idx < scos.length - 1, hasPrevious: idx > 0, ids: scos.map((x) => x.id) },
      // SCORM 2004 navigation requests move between the package's lessons once the SCO has terminated.
      onNavigate: (req) => setTimeout(() => navigate(req), 0),
    });
    delete w.API;
    delete w.API_1484_11;
    (w as unknown as Record<string, unknown>)[runtime.apiName] = runtime.api;
    const leave = () => runtime.abandon();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      runtime.abandon();
      if ((w as unknown as Record<string, unknown>)[runtime.apiName] === runtime.api) delete (w as unknown as Record<string, unknown>)[runtime.apiName];
    };
  }, [ready, sco, src.version, src.mode, scos, idx, me, learnerId, learnerName, launch]);

  useEffect(() => {
    const on = () => setFullscreen(document.fullscreenElement === frameWrap.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const statusOf = (a: ScormSaved | undefined) =>
    !a ? { icon: Circle, label: "Not started", cls: "text-muted-foreground" } : a.success === "passed" ? { icon: CheckCircle2, label: "Passed", cls: "text-emerald-600" } : a.success === "failed" ? { icon: XCircle, label: "Failed", cls: "text-red-600" } : a.completion === "completed" ? { icon: CheckCircle2, label: "Completed", cls: "text-emerald-600" } : { icon: CircleDot, label: "In progress", cls: "text-amber-600" };
  const current = sco ? mine.find((a) => a.scoId === sco.id) : undefined;
  const shown = live ?? (current ? { completion: current.completion, success: current.success, scorePercent: current.scorePercent, totalSeconds: current.totalSeconds, exit: "" } : null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary" className="gap-1">
          <Package className="size-3.5" /> {src.versionLabel}
        </Badge>
        {!isLearner && <Badge variant="outline">Preview — results aren&apos;t recorded</Badge>}
        {shown && (
          <span className="text-muted-foreground">
            {shown.success !== "unknown" ? (shown.success === "passed" ? "Passed" : "Failed") : shown.completion === "completed" ? "Completed" : shown.completion === "not attempted" ? "Not started" : "In progress"}
            {shown.scorePercent != null && ` · Score ${shown.scorePercent}%`}
            {shown.totalSeconds > 0 && ` · ${fmtTime(shown.totalSeconds)}`}
          </span>
        )}
      </div>
      <div className={cn("grid gap-3", scos.length > 1 && "lg:grid-cols-[220px_1fr]")}>
        {scos.length > 1 && (
          <nav className="space-y-1 rounded-xl border p-2" aria-label="Lessons in this package">
            {scos.map((s, i) => {
              const st = statusOf(mine.find((a) => a.scoId === s.id));
              return (
                <button key={s.id} type="button" onClick={() => (setScoId(s.id), setLive(null))} className={cn("flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted", s.id === sco?.id && "bg-accent")}>
                  <st.icon className={cn("mt-0.5 size-4 shrink-0", st.cls)} aria-label={st.label} />
                  <span className="min-w-0">
                    <span className="block truncate">
                      {i + 1}. {s.title}
                    </span>
                    {isLearner && <span className="text-xs text-muted-foreground">{st.label}</span>}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
        <div ref={frameWrap} className={cn("flex flex-col overflow-hidden rounded-xl border bg-card", fullscreen ? "h-dvh rounded-none" : "h-[78vh]")}>
          <div className="flex h-10 shrink-0 items-center gap-2 border-b px-3 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{sco?.title}</span>
            <Button type="button" variant="ghost" size="xs" onClick={() => (setLive(null), setLaunch((n) => n + 1))} title="Reload this lesson (your progress is kept)">
              Reload
            </Button>
            <Button type="button" variant="ghost" size="icon-xs" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : frameWrap.current?.requestFullscreen?.())} aria-label={fullscreen ? "Exit full screen" : "Full screen"}>
              {fullscreen ? <Minimize /> : <Maximize />}
            </Button>
          </div>
          <div className="min-h-0 flex-1 bg-white">
            {ready && sco ? (
              <iframe key={`${sco.id}:${launch}`} src={src.base + sco.href} title={sco.title} className="size-full" allow="fullscreen; autoplay" onLoad={assetOpened} />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                {src.state === "loading" ? (
                  <>
                    <Loader2 className="size-6 animate-spin" /> Loading the package…
                  </>
                ) : (
                  <>
                    <TriangleAlert className="size-6 text-amber-500" />
                    {src.state === "unsupported" && "This browser can't run SCORM packages (service workers are turned off). Try an up-to-date Chrome, Edge, Firefox or Safari."}
                    {src.state === "missing" && "This package hasn't been uploaded in this browser. In production it loads from storage."}
                    {src.state === "preparing" && "The package is being prepared. It opens here in a moment."}
                    {src.state === "refused" && "This package didn't pass its checks, so it can't be opened. Ask the Super Administrator to add it again."}
                    {src.state === "error" && "The package couldn't be opened."}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
