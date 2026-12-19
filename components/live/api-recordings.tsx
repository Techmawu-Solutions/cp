"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Download, Eye, Film, HardDrive, Loader2, Play, Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AppSelect } from "@/components/common/app-select";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { VideoPlayer } from "@/components/media/video-player";
import { PageLoading } from "@/components/api/load-state";
import { openRecording, useRecording, useRecordings, type RecordingRow } from "@/lib/api/recordings";
import { loadState } from "@/lib/sources/load";
import { useCurrentUser, useScope } from "@/lib/session";
import { fmtDateLong, fmtDuration, fmtNumber } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/**
 * Recordings on the server (spec section 34, cpback Phase 6c): the library
 * as cards, and the player. Playback comes from a signed address good for
 * the recording's length and a margin; downloading only where section 34.2
 * allows it, and otherwise a moving watermark with the viewer's name.
 */

const SORTS = {
  newest: (a: RecordingRow, b: RecordingRow) => b.recorded_on.localeCompare(a.recorded_on),
  oldest: (a: RecordingRow, b: RecordingRow) => a.recorded_on.localeCompare(b.recorded_on),
  views: (a: RecordingRow, b: RecordingRow) => b.views - a.views,
  longest: (a: RecordingRow, b: RecordingRow) => b.duration_seconds - a.duration_seconds,
};

export function ApiRecordingsGrid({ courseId, pageSize = 12 }: { courseId?: string; pageSize?: number }) {
  const { query, rows, meta } = useRecordings(courseId);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("__all");
  const [sort, setSort] = useState<keyof typeof SORTS>("newest");
  const [limit, setLimit] = useState(pageSize);
  const state = loadState(true, query);
  if (state.pending) return <PageLoading state={state} />;

  const subjects = [...new Set(rows.map((r) => r.subject.name))].sort().map((s) => ({ value: s, label: s }));
  const q = search.trim().toLowerCase();
  const filtered = rows.filter((r) => (subject === "__all" || r.subject.name === subject) && (!q || `${r.title} ${r.subject.name} ${r.class} ${r.teacher}`.toLowerCase().includes(q))).sort(SORTS[sort]);
  const visible = filtered.slice(0, limit);

  if (rows.length === 0)
    return <EmptyState icon={Film} title="No recordings yet" description={meta?.recording_on === false ? "Recording isn't set up on this platform yet, so live classes aren't recorded." : "Recordings appear automatically after a live class ends."} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => (setSearch(e.target.value), setLimit(pageSize))} placeholder="Search recordings" className="pl-8" aria-label="Search recordings" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {subjects.length > 1 && <AppSelect aria-label="Subject" className="sm:w-48" value={subject} onChange={(v) => (setSubject(v), setLimit(pageSize))} options={[{ value: "__all", label: "All subjects" }, ...subjects]} />}
          <AppSelect
            aria-label="Sort"
            className={cn("sm:w-40", subjects.length <= 1 && "col-span-2")}
            value={sort}
            onChange={(v) => setSort(v as keyof typeof SORTS)}
            options={[
              { value: "newest", label: "Newest first" },
              { value: "oldest", label: "Oldest first" },
              { value: "views", label: "Most viewed" },
              { value: "longest", label: "Longest" },
            ]}
          />
        </div>
      </div>
      {filtered.length === 0 ? (
        <EmptyState icon={Film} title="No matches" description="No recording matches your search." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {visible.map((r) => (
            <RecordingCard key={r.id} r={r} />
          ))}
        </div>
      )}
      {filtered.length > limit && (
        <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
          <span>
            Showing {visible.length} of {filtered.length}
          </span>
          <Button variant="outline" onClick={() => setLimit(limit + pageSize)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}

/** A flat card in the subject's colour (no gradients). */
function RecordingCard({ r }: { r: RecordingRow }) {
  const ready = r.status === "ready";
  const body = (
    <>
      <div className="relative aspect-video overflow-hidden rounded-t-xl text-white" style={{ background: r.subject.color || "var(--primary)" }}>
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span className="rounded-md bg-black/30 px-1.5 py-0.5 text-[11px] font-medium" data-no-translate>
            {r.class}
          </span>
          <span className="text-[11px] font-semibold tracking-wider uppercase opacity-80" data-no-translate>
            {r.subject.code}
          </span>
        </div>
        <p className="absolute inset-x-0 bottom-0 line-clamp-2 bg-black/40 p-3 pr-20 text-lg leading-tight font-semibold" data-no-translate>
          {r.subject.name}
        </p>
        {ready && <span className="absolute right-2 bottom-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium tabular-nums">{fmtDuration(r.duration_seconds)}</span>}
        {ready ? (
          <span className="absolute top-1/2 left-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition-transform group-hover:scale-110">
            <Play className="ml-0.5 size-5 fill-current" />
          </span>
        ) : (
          <span className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium">
            <Loader2 className="size-3.5 animate-spin" /> Processing
          </span>
        )}
      </div>
      <div className="space-y-1.5 p-3">
        <p className="line-clamp-2 font-medium group-hover:underline" data-no-translate>
          {r.title}
        </p>
        <p className="truncate text-sm text-muted-foreground" data-no-translate>
          {r.teacher}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" /> {fmtDateLong(r.recorded_on)}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Eye className="size-3.5" /> {fmtNumber(r.views)} {r.views === 1 ? "view" : "views"}
          </span>
          {ready && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <HardDrive className="size-3.5" /> {fmtNumber(r.size_mb)} MB
            </span>
          )}
        </div>
      </div>
    </>
  );
  return (
    <Link href={`/recordings/${r.id}`} className="group overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow hover:shadow-md">
      {body}
    </Link>
  );
}

/** The player page. Opening it asks the server for the addresses, which counts a view. */
export function ApiRecordingView({ id }: { id: string }) {
  const router = useRouter();
  const me = useCurrentUser();
  const { schoolId } = useScope();
  const { query, recording } = useRecording(id);
  const ready = recording?.status === "ready";
  const address = useQuery({
    queryKey: ["recording-address", schoolId, id],
    queryFn: () => openRecording(schoolId!, id),
    enabled: ready && !!schoolId,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const state = loadState(true, query);
  if (state.pending) return <PageLoading state={state} />;
  if (!recording)
    return <EmptyState title="Recording not available" description="It may belong to a class you're not part of." action={<Button onClick={() => router.back()}>Go back</Button>} className="mt-10" />;

  const coursePath = me?.portal === "student" ? `/learn/${recording.course.id}` : me?.portal === "teacher" ? `/teacher/courses/${recording.course.id}` : null;
  const download = address.data?.download ?? null;
  return (
    <>
      <PageHeader
        breadcrumbs={coursePath ? [{ label: recording.course.title, href: coursePath }, { label: "Recording" }] : [{ label: "Recordings" }]}
        title={<span data-no-translate>{recording.title}</span>}
        description={
          <span data-no-translate>
            {recording.subject.name} — {recording.class} · {fmtDateLong(recording.recorded_on)}
            {ready && ` · ${fmtDuration(recording.duration_seconds)}`}
          </span>
        }
        actions={
          download && (
            <a href={download} className={buttonVariants({ variant: "outline" })} download>
              <Download /> Download
            </a>
          )
        }
      />
      {!ready ? (
        <EmptyState icon={Loader2} title="Recording is still processing" description="It will appear here automatically when it's ready." className="mt-10" />
      ) : address.isError ? (
        <EmptyState title="The recording couldn't be opened" description="Try again in a moment." action={<Button onClick={() => void address.refetch()}>Try again</Button>} className="mt-10" />
      ) : !address.data ? (
        <div className="flex aspect-video items-center justify-center rounded-xl border bg-muted">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_320px]">
          <VideoPlayer src={address.data.play} title={recording.title} protect={!download} watermark={me ? `${me.user.name} · ${me.user.username ?? me.user.email}` : undefined} />
          <Card>
            <CardHeader>
              <CardTitle>About this recording</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Detail label="Teacher" value={recording.teacher} />
              <Detail label="Class" value={recording.class} />
              <Detail label="Subject" value={recording.subject.name} />
              <Detail label="Recorded" value={fmtDateLong(recording.recorded_on)} own={false} />
              <Detail label="Views" value={fmtNumber(recording.views)} own={false} />
              <Detail label="Size" value={`${fmtNumber(recording.size_mb)} MB`} own={false} />
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

function Detail({ label, value, own = true }: { label: string; value: string; own?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium" {...(own ? { "data-no-translate": true } : {})}>
        {value}
      </span>
    </div>
  );
}

/** A course's recordings, under its Live classes tab, for readers who may watch them. */
export function CourseRecordings({ courseId }: { courseId: string }) {
  const me = useCurrentUser();
  if (!me?.can("live_classes.recordings")) return null;
  return (
    <section className="mt-8 space-y-3">
      <h2 className="text-lg font-semibold">Recordings</h2>
      <ApiRecordingsGrid courseId={courseId} pageSize={8} />
    </section>
  );
}
