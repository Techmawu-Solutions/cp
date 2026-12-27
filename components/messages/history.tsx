"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PageLoading } from "@/components/api/load-state";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { AudienceText, CHANNEL, FAILURE, REASON } from "@/components/messages/labels";
import { errorText } from "@/lib/errors";
import { fmtDateTime } from "@/lib/helpers";
import { whatsAppUrl, type Channel, type MessageRecipient, type MessageRow, type RecipientFilter } from "@/lib/message-center";
import { MESSAGES_PER_PAGE, useMessageActions, useMessageDetail, useMessageHistory } from "@/lib/sources/message-center";
import type { ID } from "@/lib/types";

const TONE: Record<string, string> = {
  waiting: "border-amber-500/40 text-amber-700 dark:text-amber-400",
  scheduled: "border-amber-500/40 text-amber-700 dark:text-amber-400",
  sent: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400",
  delivered: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400",
  failed: "border-destructive/40 text-destructive",
  cancelled: "text-muted-foreground",
};
const STATUS: Record<string, string> = { waiting: "Waiting", scheduled: "Scheduled", sent: "Sent", delivered: "Delivered", failed: "Failed", cancelled: "Cancelled" };

function Status({ value }: { value: string }) {
  return (
    <Badge variant="outline" className={TONE[value]}>
      {STATUS[value] ?? value}
    </Badge>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages < 2) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm">
      <span className="text-muted-foreground">{`Page ${page} of ${pages}`}</span>
      <Button size="icon-sm" variant="outline" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft className="size-4" />
      </Button>
      <Button size="icon-sm" variant="outline" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/** "12 sent, 1 failed", by channel. */
function Counts({ message }: { message: MessageRow }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {message.channels.map((c) => {
        const n = message.counts[c];
        const Icon = CHANNEL[c].icon;
        return (
          <span key={c} className="inline-flex items-center gap-1">
            <Icon className="size-3.5" aria-label={CHANNEL[c].label} />
            {n ? (
              <>
                <span>{`${n.sent + n.delivered} sent`}</span>
                {n.waiting > 0 && <span className="text-amber-700 dark:text-amber-400">{c === "whatsapp" ? `${n.waiting} for you to send` : `${n.waiting} waiting`}</span>}
                {n.failed > 0 && <span className="text-destructive">{`${n.failed} failed`}</span>}
              </>
            ) : (
              <span data-no-translate>{CHANNEL[c].label}</span>
            )}
          </span>
        );
      })}
    </div>
  );
}

export function MessageHistory({ onOpen }: { onOpen: (id: ID) => void }) {
  const [page, setPage] = useState(1);
  const { state, data } = useMessageHistory(page);
  if (!data) return <PageLoading state={state} />;
  if (data.total === 0) return <EmptyState title="No messages yet" description="Messages you send or schedule show here, with what became of each one." />;
  return (
    <>
      <Card className="gap-0 divide-y overflow-hidden p-0">
        {data.rows.map((m) => (
          <button key={m.id} type="button" onClick={() => onOpen(m.id)} className="block w-full space-y-1.5 px-4 py-3 text-left hover:bg-muted/50">
            <span className="flex items-start gap-3">
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 font-medium" data-no-translate>
                  {m.subject ?? m.body}
                </span>
                <span className="block text-xs text-muted-foreground">
                  <AudienceText message={m} />
                </span>
              </span>
              <span className="shrink-0 text-right">
                <Status value={m.status} />
                <span className="mt-1 block text-xs text-muted-foreground" data-no-translate>
                  {fmtDateTime(m.sent_at ?? m.scheduled_at)}
                </span>
              </span>
            </span>
            {m.failure ? <span className="block text-xs text-destructive">{FAILURE[m.failure] ?? FAILURE.error}</span> : <Counts message={m} />}
          </button>
        ))}
      </Card>
      <Pager page={page} pages={Math.ceil(data.total / MESSAGES_PER_PAGE)} onPage={setPage} />
    </>
  );
}

export function MessageSheet({ id, onClose }: { id: ID | null; onClose: () => void }) {
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">{id && <Detail key={id} id={id} />}</SheetContent>
    </Sheet>
  );
}

function Detail({ id }: { id: ID }) {
  const [filter, setFilter] = useState<RecipientFilter>({ channel: null, status: null, page: 1 });
  const { state, data } = useMessageDetail(id, filter);
  const actions = useMessageActions();
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const m = data?.message;
  const act = async (work: () => Promise<void>, done?: string) => {
    setBusy(true);
    try {
      await work();
      if (done) toast.success(done);
    } catch (e) {
      toast.error(errorText(e, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };
  if (!data || !m)
    return (
      <>
        <SheetHeader>
          <SheetTitle>Message</SheetTitle>
        </SheetHeader>
        <div className="px-4">
          <PageLoading state={state} />
        </div>
      </>
    );
  const failed = m.status === "failed" || (m.counts.sms?.failed ?? 0) + (m.counts.email?.failed ?? 0) > 0;
  return (
    <>
      <SheetHeader>
        <SheetTitle data-no-translate={m.subject ? true : undefined}>{m.subject ?? "Message"}</SheetTitle>
        <SheetDescription>
          <AudienceText message={m} />
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-4 px-4 pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Status value={m.status} />
          <span data-no-translate>{[fmtDateTime(m.sent_at ?? m.scheduled_at), m.author].filter(Boolean).join(" · ")}</span>
        </div>
        <p className="rounded-xl border bg-muted/40 p-3 text-sm break-words whitespace-pre-wrap" data-no-translate>
          {m.body}
        </p>
        {m.failure && <p className="text-sm text-destructive">{FAILURE[m.failure] ?? FAILURE.error}</p>}
        <Counts message={m} />
        {(m.status === "scheduled" || failed) && (
          <div className="flex flex-wrap gap-2">
            {m.status === "scheduled" && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setCancelling(true)}>
                <XCircle className="size-4" /> Cancel this message
              </Button>
            )}
            {failed && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => actions.retry(id), "Sending again.")}>
                <RotateCcw className="size-4" /> {m.status === "failed" ? "Send again" : "Send the failed ones again"}
              </Button>
            )}
          </div>
        )}
        {m.status === "sent" && (
          <>
            {(m.counts.whatsapp?.waiting ?? 0) > 0 && (
              <p className="rounded-lg border border-emerald-600/30 bg-emerald-500/5 p-3 text-sm">WhatsApp messages are sent by you. Open each chat, press Send in WhatsApp, then tick it here.</p>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {m.channels.length > 1 && (
                <AppSelect
                  size="sm"
                  aria-label="Sent by"
                  value={filter.channel ?? "__all"}
                  onChange={(v) => setFilter({ ...filter, channel: v === "__all" ? null : (v as Channel), page: 1 })}
                  options={[{ value: "__all", label: "SMS, WhatsApp and email" }, ...m.channels.map((c) => ({ value: c, label: CHANNEL[c].label }))]}
                />
              )}
              <AppSelect
                size="sm"
                aria-label="Status"
                value={filter.status ?? "__all"}
                onChange={(v) => setFilter({ ...filter, status: v === "__all" ? null : (v as RecipientFilter["status"]), page: 1 })}
                options={[
                  { value: "__all", label: "Any status" },
                  { value: "waiting", label: "Waiting" },
                  { value: "sent", label: "Sent" },
                  { value: "failed", label: "Failed" },
                ]}
              />
            </div>
            <ul className="divide-y rounded-lg border">
              {data.recipients.length === 0 && <li className="p-3 text-sm text-muted-foreground">Nobody here.</li>}
              {data.recipients.map((r) => (
                <Recipient key={r.id} r={r} busy={busy} onMark={(done) => void act(() => actions.mark(id, r.id, done))} />
              ))}
            </ul>
            <Pager page={filter.page} pages={Math.ceil(data.total / data.per_page)} onPage={(page) => setFilter({ ...filter, page })} />
          </>
        )}
      </div>
      <ConfirmDialog open={cancelling} onOpenChange={setCancelling} title="Cancel this message?" description="Nobody will get it." confirmLabel="Cancel the message" destructive onConfirm={() => void act(() => actions.cancel(id), "Message cancelled.")} />
    </>
  );
}

function Recipient({ r, busy, onMark }: { r: MessageRecipient; busy: boolean; onMark: (done: boolean) => void }) {
  const Icon = CHANNEL[r.channel].icon;
  return (
    <li className="flex items-center gap-3 px-3 py-2 text-sm">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-label={CHANNEL[r.channel].label} />
      <div className="min-w-0 flex-1">
        <p className="truncate" data-no-translate>
          {r.name}
        </p>
        <p className="truncate text-xs text-muted-foreground" data-no-translate>
          {r.address}
        </p>
        {r.reason && <p className="text-xs text-destructive">{REASON[r.reason] ?? REASON.refused}</p>}
      </div>
      {r.channel === "whatsapp" && r.body ? (
        <div className="flex shrink-0 items-center gap-3">
          <a href={whatsAppUrl(r.address, r.body)} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-muted">
            <ExternalLink className="size-3.5" /> Open chat
          </a>
          <label className="flex items-center gap-1.5 text-xs">
            <Checkbox checked={r.status === "sent"} disabled={busy} onCheckedChange={(v) => onMark(!!v)} /> Sent
          </label>
        </div>
      ) : (
        <Status value={r.status} />
      )}
    </li>
  );
}
