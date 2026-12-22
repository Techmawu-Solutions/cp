"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, FileText, Loader2, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { refused } from "@/components/live/api-live";
import { api, unwrap } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/courses";
import type { LiveRow } from "@/lib/api/live";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { LiveKitRoom } from "@/lib/live/use-livekit-room";
import { useScope } from "@/lib/session";
import { fmtBytes } from "@/lib/helpers";

/**
 * Files the teacher shares in a live class (spec section 32): uploaded to
 * the server and listed for everyone in the class, who can open or download
 * them. A data message on "files" tells the room to look again.
 */

export type SharedFile = NonNullable<Awaited<ReturnType<typeof listFiles>>>[number];
const TOPIC = "files";
/** What can be shared: documents and pictures, as in a chat. */
const ACCEPT = ".pdf,.docx,.xlsx,.pptx,.csv,.png,.jpg,.jpeg,.gif,.webp,.txt,.md";

async function listFiles(schoolId: string, sessionId: string | null, liveId: string) {
  return (await unwrap(api.GET("/v1/live-classes/{live}/files", { headers: scope(schoolId, sessionId), params: { path: { live: liveId } } }))).data;
}

export function useLiveFiles(live: LiveRow, room: LiveKitRoom) {
  const { schoolId, sessionId } = useScope();
  const host = live.my_role === "host";
  const query = useQuery({
    queryKey: schoolKey(schoolId, "live-files", live.id),
    queryFn: () => listFiles(schoolId!, sessionId, live.id),
    enabled: !!schoolId && room.state === "connected",
    // The data message brings changes at once; this catches a missed one.
    refetchInterval: 60_000,
    retry: retryUnlessRefused,
  });
  const { refetch } = query;
  const { listen, publish } = room;
  useEffect(
    () =>
      listen(TOPIC, (text, from) => {
        if (from.role !== "host") return;
        void refetch();
        if (!host && text.startsWith("shared:")) toast.message("The teacher shared a file", { description: text.slice("shared:".length) });
      }),
    [listen, refetch, host],
  );
  const headers = () => scope(schoolId!, sessionId);
  return {
    files: query.data ?? [],
    loading: query.isPending,
    /** Fresh addresses: they last a few minutes. */
    fresh: async () => (await refetch()).data ?? [],
    share: async (file: File, onProgress: (share: number) => void) => {
      const fileId = await uploadFile(schoolId!, sessionId, file, onProgress, "live");
      const shared = (await unwrap(api.POST("/v1/live-classes/{live}/files", { headers: headers(), params: { path: { live: live.id } }, body: { file_id: fileId } }))).data;
      await publish(TOPIC, `shared:${shared.name}`);
      await refetch();
      return shared;
    },
    unshare: async (id: string) => {
      await unwrap(api.DELETE("/v1/live-classes/{live}/files/{sharedFile}", { headers: headers(), params: { path: { live: live.id, sharedFile: id } } }));
      await publish(TOPIC, "removed");
      await refetch();
    },
  };
}

export type LiveFiles = ReturnType<typeof useLiveFiles>;

/** The Files panel beside the room: the teacher shares, everyone opens or downloads. */
export function FilesPanel({ files, host }: { files: LiveFiles; host: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const share = async (file: File) => {
    setProgress(0);
    try {
      const shared = await files.share(file, setProgress);
      toast.success("File shared with the class", { description: shared.name });
    } catch (e) {
      refused(e, "The file couldn't be shared. Try again.");
    }
    setProgress(null);
  };
  const open = async (id: string, download: boolean) => {
    try {
      const row = (await files.fresh()).find((f) => f.id === id);
      const url = download ? row?.download : row?.url;
      if (!url) return toast.message("This file is still being checked", { description: "Try again in a moment." });
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download = row!.name;
        a.click();
      } else window.open(url, "_blank", "noopener");
    } catch (e) {
      refused(e, "The file couldn't be opened.");
    }
  };
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-2xl bg-slate-900 ring-1 ring-white/10">
      <div className="border-b border-white/10 p-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Paperclip className="size-4" /> Files
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">{host ? "Share a worksheet, reading or picture with the class." : "Files the teacher shared with the class."}</p>
        {host && (
          <>
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void share(f);
              }}
            />
            <Button size="sm" className="mt-2 w-full" disabled={progress !== null} onClick={() => input.current?.click()}>
              {progress !== null ? <Loader2 className="animate-spin" /> : <Paperclip />} {progress !== null ? `Uploading… ${Math.round(progress * 100)}%` : "Share a file"}
            </Button>
            <p className="mt-1 text-[11px] text-slate-500">PDF, Word, Excel, CSV, text or a picture.</p>
          </>
        )}
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {files.loading && (
          <li className="flex items-center gap-2 p-2 text-sm text-slate-400">
            <Loader2 className="size-4 animate-spin" /> Loading…
          </li>
        )}
        {!files.loading && files.files.length === 0 && <li className="p-2 text-sm text-slate-400">No files shared yet.</li>}
        {files.files.map((f) => (
          <li key={f.id} className="flex items-center gap-2 rounded-lg p-2 hover:bg-white/5">
            <FileText className="size-5 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm" data-no-translate title={f.name}>
                {f.name}
              </p>
              <p className="text-xs text-slate-400">
                {fmtBytes(f.size_bytes)} · <span data-no-translate>{f.shared_by}</span>
                {!f.ready && " · checking"}
              </p>
            </div>
            <Button size="icon" variant="ghost" className="size-7" aria-label={`Open ${f.name}`} disabled={!f.ready} onClick={() => void open(f.id, false)}>
              <ExternalLink />
            </Button>
            <Button size="icon" variant="ghost" className="size-7" aria-label={`Download ${f.name}`} disabled={!f.ready} onClick={() => void open(f.id, true)}>
              <Download />
            </Button>
            {host && (
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label={`Stop sharing ${f.name}`}
                disabled={removing === f.id}
                onClick={async () => {
                  setRemoving(f.id);
                  try {
                    await files.unshare(f.id);
                  } catch (e) {
                    refused(e, "It couldn't be removed.");
                  }
                  setRemoving(null);
                }}
              >
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
