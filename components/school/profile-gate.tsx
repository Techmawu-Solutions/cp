"use client";

import { AlertTriangle, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SchoolForm } from "@/components/forms/school-form";
import { PageLoading } from "@/components/api/load-state";
import { lockedForSchool, missingProfileFields } from "@/lib/school-profile";
import { gainsSignInCode, useSchoolProfile } from "@/lib/sources/school-profile";
import { useRun } from "@/lib/use-run";

/**
 * Shown instead of the school workspace while the profile is incomplete
 * (spec section 5.2). The administrator can't continue setup until it's saved.
 */
export function ProfileGate() {
  const { state, school, takenCodes, save } = useSchoolProfile();
  const [, run] = useRun();
  if (state.pending || state.error) return <PageLoading state={state} />;
  if (!school) return null;
  const missing = missingProfileFields(school);
  return (
    <div className="mx-auto max-w-3xl py-4">
      <div className="mb-6 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15">
          <ClipboardList className="size-5 text-amber-600" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Complete your school profile</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {school.name} was added to the platform without some details. Please provide them before continuing to set up your school — they&apos;re used for official reporting and district, regional and national analytics.
          </p>
        </div>
      </div>
      <Card className="mb-4 border-amber-500/40 bg-amber-500/5">
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <AlertTriangle className="size-4 text-amber-600" />
          <span className="font-medium">Missing:</span>
          {missing.map((m) => (
            <Badge key={m.key} variant="outline" className="border-amber-500/50">
              {m.label}
            </Badge>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>School profile</CardTitle>
          <CardDescription>Every field marked * is required.</CardDescription>
        </CardHeader>
        <CardContent>
          <SchoolForm
            initial={school}
            takenCodes={takenCodes}
            locked={lockedForSchool(school)}
            submitLabel="Save and continue"
            validateOnMount
            onSubmit={(v) =>
              run(async () => {
                const code = gainsSignInCode(school, v);
                await save(v, "School profile completed", missing.map((m) => m.label).join(", "));
                toast.success("Profile complete — you can now continue setting up your school");
                if (code) toast.message("Sign in with your school code from now on", { description: `Next time, sign in with your school code, ${code}, and your password — not your email.`, duration: 12000 });
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
