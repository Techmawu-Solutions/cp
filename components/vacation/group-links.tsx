"use client";

import { Fragment, useState } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageLoading } from "@/components/api/load-state";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner, useSessionEditable } from "@/components/academic/session-banner";
import { Field } from "@/components/forms/field";
import { NoBatch } from "@/components/vacation/no-batch";
import { useServerGroupLinks, type GroupLinksPage } from "@/lib/api/vacation-groups";
import { errorText } from "@/lib/errors";
import { cleanGroupLink, GROUP_APPS, type GroupApp, type GroupLink, type GroupUrls } from "@/lib/group-links";
import { useCurrentUser, useScope } from "@/lib/session";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";

const APPS = Object.keys(GROUP_APPS) as GroupApp[];
const EXAMPLE: Record<GroupApp, string> = { whatsapp: "https://chat.whatsapp.com/…", katon_chat: "https://…" };
const WRONG: Record<GroupApp, string> = {
  whatsapp: "Paste the group's invite link. It starts with https://chat.whatsapp.com/",
  katon_chat: "Paste the whole link. It starts with https://",
};

/** Group links for the batch on screen, on the server (spec section 49.1.4.5). */
export function ServerGroupLinks() {
  const { schoolId, sessionId } = useScope();
  const editable = useSessionEditable();
  const canEdit = !!useCurrentUser()?.can("vacation.registrations");
  const { query, save } = useServerGroupLinks(schoolId, sessionId);
  if (schoolId && !sessionId) return <NoBatch />;
  if (!query.data) return <PageLoading state={loadState(true, query)} />;
  return (
    <GroupLinksPageView
      key={sessionId}
      page={query.data}
      editable={editable && canEdit}
      onSave={async (p) => {
        await save.mutateAsync({ everyone: p.everyone, programmes: p.programmes.map(({ id, whatsapp, katon_chat }) => ({ id, whatsapp, katon_chat })), classes: p.classes.map(({ id, whatsapp, katon_chat }) => ({ id, whatsapp, katon_chat })) });
      }}
    />
  );
}

/** The page itself, for the server and the in-browser demo alike. */
export function GroupLinksPageView({ page, editable, onSave }: { page: GroupLinksPage; editable: boolean; onSave: (page: GroupLinksPage) => Promise<void> }) {
  const [edited, setEdited] = useState<GroupLinksPage | null>(null);
  const [busy, setBusy] = useState(false);
  const draft = edited ?? page;
  const rows: GroupUrls[] = [draft.everyone, ...draft.programmes, ...draft.classes];
  const wrong = (app: GroupApp, url: string | null) => !!url?.trim() && cleanGroupLink(app, url) === null;
  const valid = rows.every((r) => APPS.every((app) => !wrong(app, r[app])));
  const input = (row: GroupUrls, app: GroupApp, label: string, onChange: (url: string) => void) => (
    <Input
      type="url"
      inputMode="url"
      autoCapitalize="none"
      data-no-translate
      aria-label={label}
      aria-invalid={wrong(app, row[app])}
      title={wrong(app, row[app]) ? WRONG[app] : undefined}
      disabled={!editable}
      placeholder={EXAMPLE[app]}
      value={row[app] ?? ""}
      onChange={(e) => onChange(e.target.value)}
    />
  );
  const setIn = (list: "programmes" | "classes", id: string, app: GroupApp, url: string) => setEdited({ ...draft, [list]: draft[list].map((r) => (r.id === id ? { ...r, [app]: url } : r)) });

  const line = (list: "programmes" | "classes", row: GroupLinksPage["programmes"][number]) => (
    <tr className="border-t align-top">
      <td className={cn("px-4 py-2", list === "programmes" ? "font-medium" : "pl-8")}>
        <span data-no-translate>{row.name}</span>
        <span className="block text-xs font-normal text-muted-foreground">{list === "programmes" ? "Whole programme" : "Class"}</span>
      </td>
      {APPS.map((app) => (
        <td key={app} className="px-2 py-2">
          {input(row, app, `${row.name}: ${GROUP_APPS[app]}`, (url) => setIn(list, row.id, app, url))}
          {wrong(app, row[app]) && <p className="mt-1 text-xs text-destructive">{WRONG[app]}</p>}
        </td>
      ))}
    </tr>
  );

  return (
    <>
      <SessionBanner />
      <PageHeader
        title="Group Links"
        description="WhatsApp and Katon Chat groups for this batch. Once a student's place is confirmed, the links go in their email and in a text to the student and the parent or guardian."
        breadcrumbs={[{ label: "Vacation Classes", href: "/school/vacation" }, { label: "Group Links" }]}
      />
      <Card className="mb-4">
        <CardHeader>
          <CardTitle>One group for everyone</CardTitle>
          <CardDescription>Every registered student gets these, unless their class or programme has its own link below.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {APPS.map((app) => (
            <Field key={app} label={app === "whatsapp" ? "WhatsApp group link" : "Katon Chat group or channel link"} error={wrong(app, draft.everyone[app]) ? WRONG[app] : undefined} hint={app === "whatsapp" ? "In WhatsApp: open the group, tap its name, then Invite via link." : "Leave it empty until you have one."}>
              {input(draft.everyone, app, app === "whatsapp" ? "WhatsApp group link" : "Katon Chat group or channel link", (url) => setEdited({ ...draft, everyone: { ...draft.everyone, [app]: url } }))}
            </Field>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>A group for a programme or class</CardTitle>
          <CardDescription>Optional. A class&apos;s link is used first, then its programme&apos;s, then the one for everyone.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="w-1/4 px-4 py-2 text-left font-medium">Programme or class</th>
                {APPS.map((app) => (
                  <th key={app} className="px-2 py-2 text-left font-medium" data-no-translate>
                    {GROUP_APPS[app]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {draft.programmes.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-muted-foreground">
                    This batch has no classes yet.
                  </td>
                </tr>
              )}
              {draft.programmes.map((p) => (
                <Fragment key={p.id}>
                  {line("programmes", p)}
                  {draft.classes.filter((c) => c.programme_id === p.id).map((c) => (
                    <Fragment key={c.id}>{line("classes", c)}</Fragment>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </CardContent>
        {editable && (
          <CardFooter className="justify-end gap-2">
            <Button variant="outline" disabled={!edited || busy} onClick={() => setEdited(null)}>
              Discard
            </Button>
            <Button
              disabled={!edited || !valid || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSave(draft);
                  setEdited(null);
                  toast.success("Group links saved. New registrations get them from now on.");
                } catch (e) {
                  toast.error(errorText(e, "The links couldn't be saved. Try again."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              Save links
            </Button>
          </CardFooter>
        )}
      </Card>
    </>
  );
}

/** The student's groups to join, on the last registration step and on My Vacation Classes. */
export function GroupLinkButtons({ links, className }: { links: GroupLink[]; className?: string }) {
  if (links.length === 0) return null;
  return (
    <div className={cn("rounded-xl border border-emerald-600/30 bg-emerald-500/5 p-4 text-center", className)}>
      <p className="text-sm">Join the group for class updates. Parents can join too.</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {links.map((l) => (
          <a key={l.app} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-2 rounded-md bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-600">
            <MessageCircle className="size-4" /> {`Join on ${l.name}`}
          </a>
        ))}
      </div>
    </div>
  );
}
