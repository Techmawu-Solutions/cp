"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IMAGE_ACCEPT, imageToDataUrl, isImageFile } from "@/lib/images";

/** Button that uploads a picture, shrunk to `maxDim` pixels, and hands back its data URL. */
export function PicturePicker({ label, text, onPick, maxDim = 1200 }: { label: string; text?: string; onPick: (dataUrl: string) => void; maxDim?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (!isImageFile(f)) return toast.error("Use a PNG, JPG, WebP, GIF or SVG image");
          if (f.size > 8 * 1024 * 1024) return toast.error("Pictures must be 8 MB or smaller");
          setBusy(true);
          try {
            onPick(await imageToDataUrl(f, maxDim));
          } catch {
            toast.error("Couldn't read that picture");
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button type="button" variant="ghost" size={text ? "xs" : "icon-xs"} onClick={() => input.current?.click()} disabled={busy} aria-label={label} title={label}>
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        {text}
      </Button>
    </>
  );
}
