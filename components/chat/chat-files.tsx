"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DocumentViewer } from "@/components/media/document-viewer";
import { isImage } from "@/lib/chat";
import { useChatBackend } from "@/lib/chat-backend";
import { loadUpload, registerUpload, uploadedUrl } from "@/lib/file-registry";
import { fmtBytes } from "@/lib/helpers";
import { makePdf } from "@/lib/sample-pdf";
import type { ChatAttachment } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * A shared file's address. Files in the demo conversations have no upload
 * behind them, so they open a sample page. On the server the address lasts a
 * few minutes, so it is asked for when a picture is shown or a file opened.
 */
function useChatFile(file: ChatAttachment, wanted: boolean): string | undefined {
  const backend = useChatBackend();
  const [url, setUrl] = useState(() => (backend.fileUrl ? undefined : uploadedUrl(file.id)));
  const { id, name, mime, messageId } = file;
  useEffect(() => {
    let live = true;
    if (backend.fileUrl) {
      if (!wanted) return;
      void backend.fileUrl({ id, name, mime, size: 0, messageId }).then(
        (u) => live && setUrl(u),
        () => live && setUrl(undefined),
      );
    } else {
      void loadUpload(id).then((u) => {
        const found = u ?? (mime === "application/pdf" ? registerUpload(id, makePdf([{ text: name, size: 18, bold: true }, { text: "A sample file shared in a demo conversation.", gapBefore: 12 }])) : undefined);
        if (live) setUrl(found);
      });
    }
    return () => {
      live = false;
    };
  }, [backend, id, name, mime, messageId, wanted]);
  return url;
}

/** A picture or file in a message or in Details; opens inside the platform. */
export function ChatFile({ file, allowDownload, caption, wide }: { file: ChatAttachment; allowDownload: boolean; caption?: string; wide?: boolean }) {
  const { server } = useChatBackend();
  const [open, setOpen] = useState(false);
  const url = useChatFile(file, isImage(file) || open);
  const picture = isImage(file) && url;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} disabled={!url && !server} className={cn("block overflow-hidden rounded-xl border bg-card text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60", wide ? "w-full" : "max-w-xs")} aria-label={`Open ${file.name}`}>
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
              <span className="block truncate text-xs text-muted-foreground">{url || server ? (caption ?? fmtBytes(file.size)) : "Not on this device"}</span>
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
