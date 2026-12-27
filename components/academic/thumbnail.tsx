"use client";

import { useRef, useState } from "react";
import { ImageIcon, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { COVER_ACCEPT, coverToDataUrl, isCoverFile } from "@/lib/images";
import { cn } from "@/lib/utils";

/**
 * A class's or subject's cover picture (spec sections 18 and 19), or, while
 * it has none or the picture can't be loaded, a plain block in its colour
 * with its first letters. `size` "card" fills its box at 16:9; "icon" is a
 * small square beside a name in a list, "tile" stands at the left of a card,
 * as tall as the card.
 */
export function Cover({ url, color, name, size = "card", className }: { url?: string; color?: string; name: string; size?: "card" | "icon" | "tile"; className?: string }) {
  const [failed, setFailed] = useState<string>();
  const shown = url && url !== failed ? url : undefined;
  const card = size === "card";
  const initials = name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden bg-muted", { "size-9 rounded-md": size === "icon", "min-h-24 w-24 self-stretch rounded-xl": size === "tile", "aspect-video w-full": card }, className)}
      style={shown ? undefined : { background: color || undefined }}
      aria-hidden
    >
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL in the demo, a signed file address from cpback
        <img src={shown} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" onError={() => setFailed(shown)} />
      ) : (
        <span className={cn("absolute inset-0 grid place-items-center font-semibold", { "text-xs": size === "icon", "text-2xl": size !== "icon", "text-white": !!color, "text-muted-foreground": !color })} data-no-translate>
          {initials}
        </span>
      )}
    </div>
  );
}

/**
 * Chooses or takes away the cover picture in a class or subject form. The
 * value is "" for none, the address it already has, or a new picture as a
 * data URL (cut to 16:9 and shrunk here); the form's source saves it.
 */
export function ThumbnailPicker({ value, onChange, color, name }: { value: string; onChange: (v: string) => void; color?: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const choose = async (file: File) => {
    if (!isCoverFile(file)) return toast.error("Choose a PNG, JPEG or WebP picture");
    if (file.size > 15 * 1024 * 1024) return toast.error("That picture is too big");
    setBusy(true);
    try {
      onChange(await coverToDataUrl(file));
    } catch {
      toast.error("That picture couldn't be read. Choose another one.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <Cover url={value || undefined} color={color} name={name || "?"} className="max-w-56 rounded-md border" />
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept={COVER_ACCEPT} className="hidden" onChange={(e) => (e.target.files?.[0] && void choose(e.target.files[0]), (e.target.value = ""))} />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          {value ? <ImageIcon /> : <ImagePlus />}
          {value ? "Change picture" : "Choose picture"}
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onChange("")}>
            <Trash2 />
            Remove picture
          </Button>
        )}
      </div>
    </div>
  );
}
