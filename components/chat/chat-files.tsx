"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DocumentViewer } from "@/components/media/document-viewer";
import { isImage } from "@/lib/chat";
import { loadUpload, registerUpload, uploadedUrl } from "@/lib/file-registry";
import { fmtBytes } from "@/lib/helpers";
import { makePdf } from "@/lib/sample-pdf";
import type { ChatAttachment } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A shared file's address. Files in the demo conversations have no upload behind them, so they open a sample page. */
function useChatFile(file: ChatAttachment): string | undefined {
  const [url, setUrl] = useState(() => uploadedUrl(file.id));
  useEffect(() => {
    let live = true;
    void loadUpload(file.id).then((u) => {
      const found = u ?? (file.mime === "application/pdf" ? registerUpload(file.id, makePdf([{ text: file.name, size: 18, bold: true }, { text: "A sample file shared in a demo conversation.", gapBefore: 12 }])) : undefined);
      if (live) setUrl(found);
    });
    return () => {
      live = false;
    };
  }, [file]);
  return url;
}

/** A picture or file in a message or in Details; opens inside the platform. */
export function ChatFile({ file, allowDownload, caption, wide }: { file: ChatAttachment; allowDownload: boolean; caption?: string; wide?: boolean }) {
  const url = useChatFile(file);
  const [open, setOpen] = useState(false);
  const picture = isImage(file) && url;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} disabled={!url} className={cn("block overflow-hidden rounded-xl border bg-card text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60", wide ? "w-full" : "max-w-xs")} aria-label={`Open ${file.name}`}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture kept in this browser
          <img src={url} alt={file.name} className={cn("w-full object-cover", wide ? "aspect-square" : "max-h-56")} />
        ) : (
          <span className="flex items-center gap-3 p-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
              <FileText className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium" data-no-translate>
                {file.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{url ? (caption ?? fmtBytes(file.size)) : "Not on this device"}</span>
            </span>
          </span>
        )}
      </button>
      {open && url && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-4xl">
            <DialogTitle className="truncate pr-8" data-no-translate>
              {file.name}
            </DialogTitle>
            <DocumentViewer url={url} fileName={file.name} allowDownload={allowDownload} className="h-[70vh]" />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
