"use client";

import { useState } from "react";
import { Clapperboard, Film, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fmtClock, parseVideoLink, startVideo, videoThumbnail, type SharedVideo } from "@/lib/shared-video";

export interface CourseVideo {
  id: string;
  title: string;
  url: string;
}

const PROVIDER_LABEL = { youtube: "YouTube video", vimeo: "Vimeo video", file: "Video file" } as const;

/**
 * Play a video for the class (spec section 32.3): the teacher pastes a link (or
 * picks one of the course's videos) and it starts playing on every screen.
 */
export function PlayVideoDialog({ open, onOpenChange, courseVideos, onPlay }: { open: boolean; onOpenChange: (o: boolean) => void; courseVideos: CourseVideo[]; onPlay: (v: SharedVideo) => void }) {
  const [link, setLink] = useState("");
  const parsed = parseVideoLink(link);
  const problem = link.trim() && !parsed ? "That isn't a YouTube, Vimeo or video file link. Copy the address from the video's page (or its Share button) and paste it here." : null;
  const thumb = parsed ? videoThumbnail(parsed.provider, parsed.ref) : undefined;

  const play = (v: SharedVideo) => {
    onPlay(v);
    onOpenChange(false);
    setLink("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clapperboard className="size-5" /> Play a video for the class
          </DialogTitle>
          <DialogDescription>Paste a link and the video starts playing on every student&apos;s screen, with its sound, in step with yours. You control play, pause and where it is — no screen sharing needed.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (parsed) play(startVideo(parsed, PROVIDER_LABEL[parsed.provider]));
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="shared-video-link" className="text-sm font-medium">
              Video link
            </label>
            <Input id="shared-video-link" autoFocus inputMode="url" autoComplete="off" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" aria-invalid={!!problem} />
            <p className={problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{problem ?? "YouTube, Vimeo, or a link to an MP4 or WebM file. A link with a start time (e.g. ?t=90) starts there."}</p>
          </div>
          {parsed && (
            <div className="flex items-center gap-3 rounded-lg border p-2">
              {thumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- YouTube's own preview picture
                <img src={thumb} alt="" className="aspect-video w-28 shrink-0 rounded object-cover" />
              ) : (
                <span className="flex aspect-video w-28 shrink-0 items-center justify-center rounded bg-muted">
                  <Film className="size-6 text-muted-foreground" />
                </span>
              )}
              <div className="min-w-0 text-sm">
                <p className="font-medium">{PROVIDER_LABEL[parsed.provider]}</p>
                <p className="truncate text-xs text-muted-foreground" data-no-translate>
                  {parsed.url}
                </p>
                {parsed.start > 0 && <p className="text-xs text-muted-foreground">Starts at {fmtClock(parsed.start)}</p>}
              </div>
            </div>
          )}
          {courseVideos.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Or a video from this course</p>
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {courseVideos.map((v) => {
                  const p = parseVideoLink(v.url);
                  if (!p) return null;
                  return (
                    <li key={v.id}>
                      <button type="button" onClick={() => play(startVideo(p, v.title))} className="flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm hover:bg-muted">
                        <Film className="size-4 shrink-0 text-blue-600" />
                        <span className="min-w-0 flex-1 truncate">{v.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{PROVIDER_LABEL[p.provider]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!parsed}>
              <Play /> Play for everyone
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
