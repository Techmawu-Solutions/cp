"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AppSelect } from "@/components/common/app-select";
import { PageHeader } from "@/components/common/page-header";
import { Field } from "@/components/forms/field";
import { RequirePermission } from "@/components/layout/app-shell";
import { PageLoading } from "@/components/api/load-state";
import { GradingSchemeEditor } from "@/components/assessment/grading-scheme-editor";
import { countryScopeOf } from "@/lib/country-scope";
import { useCountryGrading } from "@/lib/sources/grading";
import { useCountryChoices } from "@/lib/sources/platform-catalogue";
import { useCurrentUser } from "@/lib/session";
import { useRun } from "@/lib/use-run";
import type { ID } from "@/lib/types";

/**
 * Each country's grading (spec section 38.2): the Super Administrator chooses
 * the country; a country administrator sets their own. Schools use it unless
 * they set their own in School Settings.
 */
export default function GradingSchemesPage() {
  return (
    <RequirePermission perm="grading.manage">
      <PageHeader title="Grading Schemes" description="How scores are shown as grades in each country's schools. A school can set its own in School Settings." />
      <Choose />
    </RequirePermission>
  );
}

function Choose() {
  const me = useCurrentUser();
  const own = countryScopeOf(me?.user);
  const countries = useCountryChoices();
  const [picked, setPicked] = useState<ID>(countries[0]?.id ?? "gh");
  const countryId = own ?? picked;
  const name = countries.find((c) => c.id === countryId)?.name ?? "";
  return (
    <div className="space-y-4">
      {!own && countries.length > 1 && (
        <Card className="max-w-3xl">
          <CardContent>
            <Field label="Country" htmlFor="grading-country">
              <AppSelect id="grading-country" className="w-56" value={countryId} onChange={setPicked} options={countries.map((c) => ({ value: c.id, label: c.name }))} />
            </Field>
          </CardContent>
        </Card>
      )}
      <CountryGrading key={countryId} countryId={countryId} name={name} />
    </div>
  );
}

function CountryGrading({ countryId, name }: { countryId: ID; name: string }) {
  const { state, scheme, set, save } = useCountryGrading(countryId);
  const [busy, run] = useRun();
  if (state.pending || state.error) return <PageLoading state={state} />;
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{name ? `Grading in ${name}` : "Grading"}</CardTitle>
        <CardDescription>{set ? "Schools in this country show grades this way unless they set their own." : "Not set yet: schools in this country use the WAEC bands until you save a scheme."}</CardDescription>
      </CardHeader>
      <CardContent>
        <GradingSchemeEditor
          key={JSON.stringify(scheme)}
          initial={scheme}
          canEdit
          busy={busy}
          onSave={(s) =>
            run(async () => {
              await save(s);
              toast.success("Grading saved");
            })
          }
        />
      </CardContent>
    </Card>
  );
}
