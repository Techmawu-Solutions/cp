"use client";

import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/common/page-header";
import { SchoolForm } from "@/components/forms/school-form";
import { BrandingSettings, ContentProtectionSettings } from "@/components/school/branding-settings";
import { DemoSigningSettings } from "@/components/school/demo-signing";
import { LevelsSettings } from "@/components/school/levels-settings";
import { ServerBrandingSettings } from "@/components/school/server-branding";
import { ReportCardSettingsCard } from "@/components/report-cards/report-card-settings";
import { SchoolGradingSettings } from "@/components/assessment/grading-scheme-editor";
import { ExamNameCard } from "@/components/vacation/exam-name-card";
import { countryIdOf } from "@/lib/data/geography";
import { VacationDetails } from "@/components/vacation/vacation-details";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { usesApi } from "@/lib/api/mode";
import { lockedForSchool } from "@/lib/school-profile";
import { gainsSignInCode, useSchoolProfile } from "@/lib/sources/school-profile";
import { useRun } from "@/lib/use-run";

export default function SchoolSettingsPage() {
  const { state, school, takenCodes, save } = useSchoolProfile();
  const [, run] = useRun();
  // Content rules haven't moved to the server yet.
  const onServer = usesApi("school");
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!school) return null;
  const vacation = school.kind === "vacation";
  return (
    <RequirePermission perm="academic_sessions.update">
      <PageHeader
        title={vacation ? "Settings" : "School Settings"}
        description={vacation ? "Branding and who signs the documents for Vacation Classes, and what they are." : onServer ? "Your school's profile, branding, who signs its documents, year groups, grading and report cards." : "Your school's profile, branding, who signs its documents, content rules, year groups and grading."} />
      <div className="space-y-4">
        {onServer ? <ServerBrandingSettings school={school} /> : (
          <>
            <BrandingSettings key={school.id} school={school} />
            <DemoSigningSettings school={school} />
          </>
        )}
        {!onServer && <ContentProtectionSettings school={school} />}
        {!vacation && <LevelsSettings key={`levels-${school.id}`} school={school} canEdit />}
        {!vacation && <SchoolGradingSettings />}
        {onServer && !vacation && <ReportCardSettingsCard />}
        {vacation && countryIdOf(school) !== "gh" && <ExamNameCard key={`exam-${school.id}`} school={school} />}
        {vacation ? <VacationDetails school={school} /> : (
        <Card className="max-w-3xl">
          <CardHeader>
            <CardTitle>School profile</CardTitle>
            <CardDescription>The school&apos;s name, location, type, categories and codes are set by the platform administrator; ask them to change these. You can keep the contact details up to date.</CardDescription>
          </CardHeader>
          <CardContent>
            <SchoolForm
              initial={school}
              takenCodes={takenCodes}
              locked={lockedForSchool(school)}
              submitLabel="Save changes"
              onSubmit={(v) =>
                run(async () => {
                  const code = gainsSignInCode(school, v);
                  await save(v, "School profile updated");
                  toast.success("School profile saved");
                  if (code) toast.message("Sign in with your school code from now on", { description: `Next time, sign in with your school code, ${code}, and your password — not your email.`, duration: 12000 });
                })
              }
            />
          </CardContent>
        </Card>
        )}
      </div>
    </RequirePermission>
  );
}
