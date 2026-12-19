"use client";

import { useRef, useState } from "react";
import { Bold, CalendarPlus, Code, FileCode, ImageIcon, Italic, Lightbulb, Link2, List, Loader2, Paperclip, Plus, Reply, Send, Smile, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formal, plainText, tidy } from "@/lib/chat";
import { useChatBackend } from "@/lib/chat-backend";
import { fmtBytes, uid } from "@/lib/helpers";
import { IMAGE_ACCEPT } from "@/lib/images";
import type { ChatAttachment, Message } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 10;
const EMOJI = ["👍", "👏", "🙏", "😀", "😂", "😊", "😍", "🤔", "😢", "🎉", "❤️", "🔥", "✅", "❌", "⭐", "💡", "📚", "✏️", "📝", "📅", "⏰", "🏫", "💻", "🙌"];

/** `more`: on phones these move from the toolbar into the + menu, so the toolbar fits. */
const TOOLS = [
  { label: "Bold", icon: Bold, more: false },
  { label: "Italic", icon: Italic, more: false },
  { label: "Code", icon: Code, more: true },
  { label: "Code block", icon: FileCode, more: true },
  { label: "List", icon: List, more: true },
  { label: "Link", icon: Link2, more: true },
] as const;

/** Unsent text of each conversation, so switching between them doesn't lose it. */
const drafts = new Map<string, string>();

/** A file picked to send; on the server it is uploaded before the message can go. */
type Picked = ChatAttachment & { uploading?: boolean };

/** `onSend` may answer false when the message didn't go, and the composer gives it back. `onMeeting` is left out where meetings aren't offered. */
export function Composer({ conversationId, disabled, replyTo, replyToName, onCancelReply, onSend, onMeeting }: { conversationId: string; disabled?: string; replyTo?: Message; replyToName?: string; onCancelReply: () => void; onSend: (body: string, files: ChatAttachment[]) => void | Promise<boolean>; onMeeting?: () => void }) {
  const backend = useChatBackend();
  const [text, setTextState] = useState(() => drafts.get(conversationId) ?? "");
  const [files, setFiles] = useState<Picked[]>([]);
  const [dropping, setDropping] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const setText = (v: string) => {
    drafts.set(conversationId, v);
    setTextState(v);
  };

  if (disabled) return <p className="border-t p-4 text-center text-sm text-muted-foreground">{disabled}</p>;

  const addFiles = (list: FileList | File[] | null) => {
    const picked = [...(list ?? [])];
    const big = picked.find((f) => f.size > MAX_BYTES);
    if (big) toast.error(`${big.name} is larger than 25 MB`);
    const room = picked.filter((f) => f.size <= MAX_BYTES).slice(0, MAX_FILES - files.length);
    for (const f of room) {
      const temp = uid("pick");
      setFiles((now) => [...now, { id: temp, name: f.name || "Picture.png", mime: f.type || "application/octet-stream", size: f.size, uploading: true }]);
      backend.attach(conversationId, f).then(
        (sent) => setFiles((now) => now.map((x) => (x.id === temp ? sent : x))),
        (e: unknown) => {
          setFiles((now) => now.filter((x) => x.id !== temp));
          toast.error(e instanceof Error && e.message ? e.message : `${f.name} couldn't be uploaded. Try again.`);
        },
      );
    }
  };

  /** Replaces the selection and puts the cursor back where typing continues. */
  const edit = (fn: (selected: string) => { text: string; from: number; to: number }) => {
    const el = box.current;
    if (!el) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const r = fn(text.slice(a, b));
    setText(text.slice(0, a) + r.text + text.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + r.from, a + r.to);
    });
  };
  const wrap = (before: string, after = before) => edit((s) => ({ text: before + s + after, from: before.length, to: before.length + s.length }));
  const bullets = () => edit((s) => ((t) => ({ text: t, from: t.length, to: t.length }))((s || "").split("\n").map((l) => `- ${l}`).join("\n")));
  const link = () => edit((s) => (/^https?:\/\//.test(s) ? { text: `[](${s})`, from: 1, to: 1 } : { text: `[${s}](https://)`, from: s.length + 11, to: s.length + 11 }));
  const insert = (t: string) => edit(() => ({ text: t, from: t.length, to: t.length }));
  const rewrite = (fn: (t: string) => string) => {
    if (!text.trim()) return toast.info("Write your message first, then ask Katon AI to improve it.");
    setText(fn(text));
    box.current?.focus();
  };

  const uploading = files.some((f) => f.uploading);
  const canSend = (!!text.trim() || files.length > 0) && !uploading;
  const send = () => {
    if (!canSend) return;
    const [body, sent] = [text, files];
    const result = onSend(body, sent);
    setText("");
    setFiles([]);
    // The server turned it down: put it back to try again.
    if (result instanceof Promise)
      void result.then((ok) => {
        if (ok) return;
        setText(body);
        setFiles(sent);
      });
  };

  const runTool = (label: (typeof TOOLS)[number]["label"]) => {
    if (label === "Bold") wrap("**");
    else if (label === "Italic") wrap("*");
    else if (label === "Code") wrap("`");
    else if (label === "Code block") wrap("```\n", "\n```");
    else if (label === "List") bullets();
    else link();
  };

  return (
    <form
      className="flex items-end gap-2 border-t p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div
        className={cn("min-w-0 flex-1 rounded-2xl border bg-background transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30", dropping && "border-primary bg-primary/5")}
        onDragOver={(e) => {
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDropping(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <div className="flex items-center gap-0.5 overflow-x-auto border-b p-1.5 [scrollbar-width:none]">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Add" title="Add" />}>
              <Plus />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-52">
              <DropdownMenuItem onClick={() => fileInput.current?.click()}>
                <Paperclip /> Attach a file
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => imageInput.current?.click()}>
                <ImageIcon /> Share a picture
              </DropdownMenuItem>
              {onMeeting && (
                <DropdownMenuItem onClick={onMeeting}>
                  <CalendarPlus /> Schedule a meeting
                </DropdownMenuItem>
              )}
              {TOOLS.filter((t) => t.more).map((t) => (
                <DropdownMenuItem key={t.label} className="sm:hidden" onClick={() => runTool(t.label)}>
                  <t.icon /> {t.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {TOOLS.map((t) => (
            <Button key={t.label} type="button" variant="ghost" size="icon-sm" className={cn(t.more && "max-sm:hidden")} onClick={() => runTool(t.label)} aria-label={t.label} title={t.label}>
              <t.icon />
            </Button>
          ))}
          <Popover>
            <PopoverTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Emoji" title="Emoji" />}>
              <Smile />
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="grid w-64 grid-cols-8 gap-0.5 p-2">
              {EMOJI.map((x) => (
                <button key={x} type="button" onClick={() => insert(x)} className="rounded-md p-1 text-lg hover:bg-muted" aria-label={x}>
                  {x}
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" size="icon-sm" aria-label="Katon AI" title="Katon AI" />}>
              <Sparkles />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Improve my message</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => rewrite(tidy)}>Tidy capitals and punctuation</DropdownMenuItem>
                <DropdownMenuItem onClick={() => rewrite(formal)}>Make it more formal</DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Popover>
            <PopoverTrigger render={<Button type="button" variant="secondary" size="sm" />}>
              <Lightbulb /> Tips
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="w-72 text-sm">
              <p className="font-medium">Writing tips</p>
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                <li>Select some words, then press Bold or Italic.</li>
                <li>Start a line with a dash to make a list.</li>
                <li>Paste or drop pictures and files into the message.</li>
                <li>Pin a message to find it again under Details.</li>
                {onMeeting && <li>Need to talk? Schedule a meeting from the plus button.</li>}
              </ul>
            </PopoverContent>
          </Popover>
          <Button type="button" variant="ghost" size="icon-sm" className="ml-auto" onClick={() => fileInput.current?.click()} aria-label="Attach a file" title="Attach a file">
            <Paperclip />
          </Button>
        </div>

        {replyTo && (
          <div className="mx-3 mt-2 flex items-center gap-2 rounded-lg border-l-2 border-primary bg-muted/60 px-2.5 py-1.5 text-xs">
            <Reply className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium">{replyToName}</span> <span data-no-translate>{plainText(replyTo.body) || replyTo.attachments?.[0]?.name}</span>
            </span>
            <button type="button" onClick={onCancelReply} aria-label="Cancel reply" className="rounded p-0.5 hover:bg-muted">
              <X className="size-3.5" />
            </button>
          </div>
        )}
        {files.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-3 pt-2">
            {files.map((f) => (
              <span key={f.id} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border bg-muted/50 py-1 pr-1 pl-2 text-xs">
                {f.uploading ? <Loader2 className="size-3 shrink-0 animate-spin" aria-label="Uploading" /> : <Paperclip className="size-3 shrink-0" />}
                <span className="truncate" data-no-translate>
                  {f.name}
                </span>
                <span className="shrink-0 text-muted-foreground">{fmtBytes(f.size)}</span>
                <button type="button" onClick={() => setFiles((now) => now.filter((x) => x.id !== f.id))} aria-label={`Remove ${f.name}`} className="rounded p-0.5 hover:bg-muted">
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          ref={box}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              addFiles(e.clipboardData.files);
            }
          }}
          rows={2}
          placeholder="Message"
          aria-label="Message"
          className="field-sizing-content max-h-48 min-h-14 w-full resize-none bg-transparent px-3.5 pt-2.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        <p className="hidden px-3.5 pb-2 text-[11px] text-muted-foreground sm:block">Enter to send · Shift+Enter for a new line · **bold** *italic* `code`</p>
      </div>
      <Button type="submit" size="icon-lg" className="size-11 shrink-0 rounded-full" disabled={!canSend} aria-label="Send" title="Send">
        <Send />
      </Button>
      <input ref={fileInput} type="file" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
      <input ref={imageInput} type="file" multiple hidden accept={IMAGE_ACCEPT} onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
    </form>
  );
}
