"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AppSelect } from "@/components/common/app-select";
import { PageHeader } from "@/components/common/page-header";
import { Field } from "@/components/forms/field";
import { RequirePermission } from "@/components/layout/app-shell";
import { CountryClassMaterials } from "@/components/class-materials/class-materials";
import { countryScopeOf } from "@/lib/country-scope";
import { useCountryChoices } from "@/lib/sources/platform-catalogue";
import { useCurrentUser } from "@/lib/session";
import type { ID } from "@/lib/types";

/**
 * A country's class materials (spec sections 9.2 and 25.4): a country
 * administrator gives classes in many of their schools a material at once; the
 * Super Administrator does the same, choosing the country first.
 */
export default function CountryClassMaterialsPage() {
  return (
    <RequirePermission perm="class_materials.manage">
      <PageHeader title="Class Materials" description="Videos, documents and links for classes in many schools at once. You can delete only what the country office added; schools can remove these from their own classes." />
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
  return (
    <div className="space-y-4">
      {!own && countries.length > 1 && (
        <Card>
          <CardContent>
            <Field label="Country" htmlFor="cm-country">
              <AppSelect id="cm-country" className="w-56" value={countryId} onChange={setPicked} options={countries.map((c) => ({ value: c.id, label: c.name }))} />
            </Field>
          </CardContent>
        </Card>
      )}
      <CountryClassMaterials key={countryId} countryId={countryId} />
    </div>
  );
}
