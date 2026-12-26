"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ExamNameField } from "@/components/forms/exam-name-field";
import { setExamNumberName } from "@/lib/actions";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { refreshSchool, scope } from "@/lib/api/workspace";
import { countryIdOf } from "@/lib/data/geography";
import { examNameProblem } from "@/lib/exam-number";
import { useRun } from "@/lib/use-run";
import type { School } from "@/lib/types";

/** What a country's Vacation Classes call the junior high exam number on the registration form (spec section 22.1). Not shown in Ghana. */
export function ExamNameCard({ school }: { school: School }) {
  const client = useQueryClient();
  const [name, setName] = useState(school.examNumberName ?? "");
  const [busy, run] = useRun();
  const error = examNameProblem(name) ?? undefined;
  const save = () =>
    run(async () => {
      if (usesApi("school")) {
        await unwrap(api.PUT("/v1/vacation/exam-number-name", { headers: scope(school.id), body: { name: name.trim() || null } }));
        await refreshSchool(client, school.id);
      } else setExamNumberName(school.id, name);
      toast.success("Saved");
    });
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Exam number</CardTitle>
        <CardDescription>Students can give this number when they register.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ExamNameField id="vac-exam-name" countryId={countryIdOf(school)} value={name} onChange={(e) => setName(e.target.value)} error={error} />
        <Button onClick={save} disabled={!!busy || !!error || name.trim() === (school.examNumberName ?? "")}>
          Save
        </Button>
      </CardContent>
    </Card>
  );
}
