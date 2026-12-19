"use client";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SessionBanner } from "@/components/academic/session-banner";
import { AnnouncementsPage } from "@/components/announcements/announcements";
import { usesApi } from "@/lib/api/mode";
import { useScope } from "@/lib/session";

/** Announcements (spec section 41): the school's to everyone at it, and each course's to its students. */
export default function AnnouncementsRoute() {
  const { schoolId } = useScope();
  if (!usesApi("school")) return <EmptyState title="Announcements are on the live platform" description="In this demo, teachers post announcements from a course's page and students read them in the learning area." className="mt-10" />;
  if (!schoolId) return <EmptyState title="Announcements belong to a school" description="Open a school workspace to read its announcements." className="mt-10" />;
  return (
    <>
      <PageHeader title="Announcements" description="From the school to everyone, and from your teachers to your classes." />
      <SessionBanner />
      <AnnouncementsPage />
    </>
  );
}
