"use client";

import { offerUsernameGeneration } from "@/components/school/username-banner";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { SchoolForm } from "@/components/forms/school-form";
import { BrandingSettings, ContentProtectionSettings } from "@/components/school/branding-settings";
import { LevelsSettings } from "@/components/school/levels-settings";
import { RequirePermission } from "@/components/layout/app-shell";
import { takenSchoolCodes } from "@/lib/school-codes";
import { updateOwnSchoolProfile } from "@/lib/actions";
import { useStore } from "@/lib/store";
import { useTenant } from "@/lib/session";
import { lockedForSchool } from "@/lib/school-profile";

export default function SchoolSettingsPage() {
  const { school } = useTenant();
  const schools = useStore((s) => s.schools);
  if (!school) return null;
  return (
    <RequirePermission perm="academic_sessions.update">
      <PageHeader title="School Settings" description="Your school's profile, branding, content rules and class levels." />
      <div className="space-y-4">
        <BrandingSettings key={school.id} school={school} />
        <ContentProtectionSettings school={school} />
        {school.kind !== "vacation" && <LevelsSettings key={`levels-${school.id}`} school={school} canEdit />}
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>School profile</CardTitle>
            <CardDescription>The school&apos;s name, location, type, categories and codes are set by the platform administrator; ask them to change these. You can keep the contact details up to date.</CardDescription>
          </CardHeader>
          <CardContent>
            <SchoolForm
              initial={school}
              takenCodes={takenSchoolCodes(schools, school.id)}
              locked={lockedForSchool(school)}
              submitLabel="Save changes"
              onSubmit={(v) => {
                updateOwnSchoolProfile(school.id, v, "School profile updated");
                toast.success("School profile saved");
              if (!school.waecCode && !school.emisCode && (v.waecCode || v.emisCode)) toast.message("Sign in with your school code from now on", { description: `Next time, sign in with your school code, ${v.waecCode || v.emisCode}, and your password — not your email.`, duration: 12000 });
                offerUsernameGeneration(school.id);
              }}
            />
          </CardContent>
        </Card>
      </div>
    </RequirePermission>
  );
}
