"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { LinkButton } from "@/components/common/link-button";
import { useCurrentUser } from "@/lib/session";
import { useMe } from "@/lib/api/identity";
import { PageSkeleton } from "@/components/common/loading";
import { ApiError } from "@/lib/api/client";
import { joinVacationWithCode, useOpenVacationClasses } from "@/lib/api/vacation-public";

/** A paid student enters the personal join code for their registration (spec section 49.1.4.2). */
export function ServerVacationJoin() {
  const me = useCurrentUser();
  const account = useMe();
  const router = useRouter();
  const openVacation = useOpenVacationClasses();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Who is signed in isn't known yet: no "Sign in" for someone who already has.
  if (account.isPending) return <main className="mx-auto max-w-md px-4 py-12"><PageSkeleton figures={false} /></main>;
  if (!me)
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <Card>
          <CardHeader>
            <CardTitle>Join with your code</CardTitle>
            <CardDescription>Sign in with the account you registered with, then enter the personal join code you were given.</CardDescription>
          </CardHeader>
          <CardContent>
            <LinkButton href="/login?next=/vacation/join">Sign in</LinkButton>
          </CardContent>
        </Card>
      </main>
    );

  if (me.portal !== "student")
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <p className="text-muted-foreground">Join codes are for the student who paid. Sign in as that student.</p>
      </main>
    );

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>Join with your code</CardTitle>
          <CardDescription>The code belongs to you alone, for this batch. Another student cannot use it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Join code" htmlFor="join-code">
            <Input id="join-code" autoCapitalize="characters" value={code} onChange={(e) => (setCode(e.target.value.toUpperCase()), setErr(null))} />
          </Field>
          {err && <p className="text-sm text-destructive">{err}</p>}
          <Button
            className="w-full"
            disabled={busy || code.trim().length < 4}
            onClick={async () => {
              setBusy(true);
              try {
                const row = await joinVacationWithCode(code.trim());
                await openVacation();
                toast.success(row.class_name ? `You're in ${row.class_name}` : "You're in your class");
                router.push("/student/dashboard");
              } catch (e) {
                setErr(e instanceof ApiError ? e.message : "That code couldn't be used.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Join my class
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
