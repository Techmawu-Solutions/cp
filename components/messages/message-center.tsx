"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PageLoading } from "@/components/api/load-state";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { UrlTabs } from "@/components/common/url-tabs";
import { ComposeMessage, EMPTY_DRAFT } from "@/components/messages/compose";
import { MessageHistory, MessageSheet } from "@/components/messages/history";
import { MessageTemplates } from "@/components/messages/templates";
import { NoBatch } from "@/components/vacation/no-batch";
import type { Draft, MessageTemplate } from "@/lib/message-center";
import { useScope } from "@/lib/session";
import { useMessageOptions } from "@/lib/sources/message-center";
import type { ID } from "@/lib/types";

/** The Message Center (spec section 41.5): write, see what was sent, keep templates. */
export function MessageCenter() {
  const { schoolId, sessionId, school } = useScope();
  const editable = useSessionEditable();
  const { state, data } = useMessageOptions();
  const router = useRouter();
  const pathname = usePathname();
  // Kept here, so looking at another tab doesn't lose what was written.
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [open, setOpen] = useState<ID | null>(null);

  if (!schoolId) return <EmptyState title="Messages are sent from a school" description="Open a school or Vacation Classes workspace to send messages." className="mt-10" />;
  if (!sessionId) return school?.kind === "vacation" ? <NoBatch /> : <EmptyState title="No academic session yet" description="Start an academic session before you send messages." className="mt-10" />;
  const go = (tab: string) => router.replace(`${pathname}?tab=${tab}`);

  return (
    <>
      <SessionBanner />
      <PageHeader title="Message Center" description="Send SMS, WhatsApp and email to students, parents and teachers, and see what became of each message." />
      {!data ? (
        <PageLoading state={state} />
      ) : (
        <UrlTabs
          tabs={[
            { value: "write", label: "Write" },
            { value: "sent", label: "Sent and scheduled" },
            { value: "templates", label: "Templates" },
          ]}
        >
          {(tab) =>
            tab === "sent" ? (
              <MessageHistory onOpen={setOpen} />
            ) : tab === "templates" ? (
              <MessageTemplates
                options={data}
                onUse={(t: MessageTemplate) => {
                  setDraft({ ...draft, subject: t.subject ?? draft.subject, body: t.body });
                  go("write");
                }}
              />
            ) : (
              <ComposeMessage
                options={data}
                draft={draft}
                onDraft={setDraft}
                editable={editable}
                onSent={(id, scheduled) => {
                  const byHand = draft.channels.includes("whatsapp") && !scheduled;
                  setDraft(EMPTY_DRAFT);
                  go("sent");
                  // WhatsApp messages still need a person: go straight to them.
                  if (byHand) setOpen(id);
                }}
              />
            )
          }
        </UrlTabs>
      )}
      <MessageSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}
