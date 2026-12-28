"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { contactsMayInterrupt } from "@/lib/contact-prompt";
import { useVacationLink, type LinkProblem } from "@/lib/sources/vacation-link";
import { useRun } from "@/lib/use-run";

/**
 * A student who joined Vacation Classes before their school added them has two
 * accounts. Signing in to both is the proof that they are the same person
 * (spec section 10.1.1).
 */
function JoinForm({ onDone, onCancel, cancelLabel }: { onDone: () => void; onCancel: () => void; cancelLabel: string }) {
  const { join } = useVacationLink();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<LinkProblem | null>(null);
  const [busy, run] = useRun();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return setProblem({ field: "identifier", message: "Enter the email you registered with." });
    if (!password) return setProblem({ field: "password", message: "Enter the password of that account." });
    void run(async () => {
      const found = await join(identifier.trim(), password);
      setProblem(found);
      if (found) return;
      toast.success("Your accounts are joined");
      onDone();
    });
  };

  return (
    <form method="post" noValidate className="grid gap-4" onSubmit={submit}>
      {problem && !problem.field && (
        <Alert variant="destructive">
          <AlertDescription>{problem.message}</AlertDescription>
        </Alert>
      )}
      <Field label="Email you registered with" htmlFor="lv-name" required hint="Or the username of that account." error={problem?.field === "identifier" ? problem.message : undefined}>
        <Input id="lv-name" autoComplete="off" autoCapitalize="none" spellCheck={false} value={identifier} aria-invalid={problem?.field === "identifier"} onChange={(e) => (setIdentifier(e.target.value), setProblem(null))} />
      </Field>
      <Field label="Password of that account" htmlFor="lv-password" required hint="Forgot it? Sign out, choose a new one with Forgot password, then join the accounts from your profile." error={problem?.field === "password" ? problem.message : undefined}>
        <PasswordInput id="lv-password" autoComplete="off" value={password} aria-invalid={problem?.field === "password"} onChange={(e) => (setPassword(e.target.value), setProblem(null))} />
      </Field>
      <p className="text-sm text-muted-foreground">Afterwards, sign in with the password of your school account. The other password stops working.</p>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Joining…" : "Join my accounts"}
        </Button>
      </DialogFooter>
    </form>
  );
}

const WHY = "If you registered for Vacation Classes yourself, you already have an account. Join it with the one from your school to keep your classes, recordings and receipts in one place.";

/** Asked once, at a student's first sign-in with their school's account. `otherwise` is shown when there is nothing to ask. */
export function LinkVacationPrompt({ otherwise }: { otherwise?: React.ReactNode }) {
  const { state, notNow } = useVacationLink();
  const pathname = usePathname();
  const [joining, setJoining] = useState(false);
  const [closed, setClosed] = useState(false);
  if (state !== "ask" || closed) return otherwise ?? null;
  if (!contactsMayInterrupt(pathname)) return null;
  const later = () => {
    setClosed(true);
    // If it can't be saved, they are simply asked again next time.
    void notNow().catch(() => undefined);
  };
  return (
    <Dialog open onOpenChange={(open) => !open && later()} disablePointerDismissal>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Have you used Katon360 Classroom before?</DialogTitle>
          <DialogDescription>{WHY}</DialogDescription>
        </DialogHeader>
        {joining ? (
          <JoinForm onDone={() => setClosed(true)} onCancel={later} cancelLabel="Not now" />
        ) : (
          <DialogFooter>
            <Button variant="outline" onClick={later}>
              No, this is my first time
            </Button>
            <Button onClick={() => setJoining(true)}>Yes, I have an account</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** On the student's own profile: their index number to copy, and joining the accounts later. */
export function StudentAccountCards() {
  const { state, examNumber } = useVacationLink();
  const [open, setOpen] = useState(false);
  return (
    <>
      {examNumber && (
        <Card>
          <CardHeader>
            <CardTitle>{examNumber.name}</CardTitle>
            <CardDescription>Your school may ask for this number. Copy it here if you forget it.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              className="tabular-nums"
              title="Copy"
              onClick={() => {
                void navigator.clipboard?.writeText(examNumber.value);
                toast.success("Number copied");
              }}
            >
              <span data-no-translate>{examNumber.value}</span> <Copy />
            </Button>
          </CardContent>
        </Card>
      )}
      {state && (
        <Card>
          <CardHeader>
            <CardTitle>Vacation Classes account</CardTitle>
            <CardDescription>{WHY}</CardDescription>
          </CardHeader>
          <CardFooter className="justify-end">
            <Button variant="outline" onClick={() => setOpen(true)}>
              Join my accounts
            </Button>
          </CardFooter>
        </Card>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Join your Vacation Classes account</DialogTitle>
            <DialogDescription>Enter the sign-in details of the account you made yourself.</DialogDescription>
          </DialogHeader>
          <JoinForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} cancelLabel="Cancel" />
        </DialogContent>
      </Dialog>
    </>
  );
}
