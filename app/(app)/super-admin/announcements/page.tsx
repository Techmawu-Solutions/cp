"use client";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { RequirePermission } from "@/components/layout/app-shell";
import { PlatformAnnouncements } from "@/components/announcements/platform-announcements";
import { usesApi } from "@/lib/api/mode";

/** Announcements to many schools at once (spec section 41.4.1): the Super Administrator's, and a Country Administrator's in their country. */
export default function PlatformAnnouncementsPage() {
  if (!usesApi("school")) return <EmptyState title="Announcements are on the live platform" description="In this demo, teachers post announcements from a course's page and students read them in the learning area." className="mt-10" />;
  return (
    <RequirePermission perm="announcements.broadcast">
      <PageHeader title="Announcements" description="Tell administrators, teachers, students or parents in many schools at once. It appears in their bells and on their Announcements page." />
      <PlatformAnnouncements />
    </RequirePermission>
  );
}
