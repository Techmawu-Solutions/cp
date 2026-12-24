"use client";

import { GroupLinksPageView, ServerGroupLinks } from "@/components/vacation/group-links";
import { NoBatch } from "@/components/vacation/no-batch";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { useSessionEditable } from "@/components/academic/session-banner";
import { usesApi } from "@/lib/api/mode";
import { cleanGroupLink, GROUP_APPS, type BatchGroupLink, type GroupApp, type GroupUrls } from "@/lib/group-links";
import { useSchoolData } from "@/lib/queries";
import { useCurrentUser } from "@/lib/session";
import { useStore } from "@/lib/store";

/** WhatsApp and Katon Chat groups for a vacation batch (spec section 49.1.4.5). */
export default function GroupLinksPage() {
  return <VacationGuard>{usesApi("school") ? <ServerGroupLinks /> : <DemoGroupLinks />}</VacationGuard>;
}

function DemoGroupLinks() {
  const d = useSchoolData();
  const canEdit = !!useCurrentUser()?.can("vacation.registrations");
  const editable = useSessionEditable();
  const session = useStore((s) => s.academicSessions).find((x) => x.id === d.sessionId);
  if (!session) return <NoBatch />;
  const saved = session.batch?.groupLinks ?? [];
  const urls = (is: (l: BatchGroupLink) => boolean): GroupUrls => ({ whatsapp: saved.find((l) => l.app === "whatsapp" && is(l))?.url ?? null, katon_chat: saved.find((l) => l.app === "katon_chat" && is(l))?.url ?? null });
  const inUse = new Set(d.classes.map((c) => c.programmeId));
  return (
    <GroupLinksPageView
      key={session.id}
      editable={editable && canEdit}
      page={{
        everyone: urls((l) => !l.classId && !l.programmeId),
        programmes: d.programmes.filter((p) => inUse.has(p.id)).map((p) => ({ id: p.id, name: p.name, ...urls((l) => l.programmeId === p.id) })),
        classes: d.classes.map((c) => ({ id: c.id, name: c.name, programme_id: c.programmeId, ...urls((l) => l.classId === c.id) })),
      }}
      onSave={async (page) => {
        const tidy = (row: GroupUrls, of: Pick<BatchGroupLink, "programmeId" | "classId">) =>
          (Object.keys(GROUP_APPS) as GroupApp[]).flatMap((app) => {
            const url = row[app] ? cleanGroupLink(app, row[app]) : null;
            return url ? [{ app, url, ...of }] : [];
          });
        const groupLinks = [...tidy(page.everyone, {}), ...page.programmes.flatMap((p) => tidy(p, { programmeId: p.id })), ...page.classes.flatMap((c) => tidy(c, { classId: c.id }))];
        const st = useStore.getState();
        st.update("academicSessions", session.id, { batch: { number: 1, ...session.batch, groupLinks } });
        st.audit({ schoolId: d.schoolId, action: "Vacation group links updated", target: `${session.name}: ${groupLinks.length}`, category: "academic" });
      }}
    />
  );
}
