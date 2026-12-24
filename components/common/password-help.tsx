"use client";

import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { LinkButton } from "@/components/common/link-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { usePasswordHelp } from "@/lib/sources/password-help";

/** "Forgot your password?" (spec section 10.1): the emailed link, or a code from the school for students who can't use one. */
export function ForgotPasswordChoice({ emailForm }: { emailForm: React.ReactNode }) {
  const [way, setWay] = useState("email");
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Forgot your password?</h1>
      <p className="mt-1 text-sm text-muted-foreground">Choose how you want to get back in.</p>
      <RadioGroup value={way} onValueChange={(v) => setWay(String(v))} className="mt-6" aria-label="How to reset your password">
        <label className="flex items-start gap-3 rounded-lg border p-3 has-data-checked:border-primary">
          <RadioGroupItem value="email" className="mt-0.5" />
          <span className="text-sm font-medium">I can open my email</span>
        </label>
        <label className="flex items-start gap-3 rounded-lg border p-3 has-data-checked:border-primary">
          <RadioGroupItem value="school" className="mt-0.5" />
          <span className="text-sm">
            <span className="block font-medium">I&apos;m a student without an email</span>
            <span className="block text-xs text-muted-foreground">Your school gives you a one-time code.</span>
          </span>
        </label>
      </RadioGroup>
      {way === "email" ? emailForm : <AskSchool />}
      <LinkButton href="/login" variant="ghost" className="mt-3 w-full">
        <ArrowLeft /> Back to sign in
      </LinkButton>
    </div>
  );
}

function AskSchool() {
  const ask = usePasswordHelp();
  const [username, setUsername] = useState("");
  const [school, setSchool] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return setError("Enter your username or one of your numbers.");
    setBusy(true);
    const problem = await ask(username.trim(), school.trim());
    setBusy(false);
    if (problem) return setError(problem);
    setError(null);
    setSent(true);
  };

  return (
    <div className="mt-6 space-y-4">
      {sent ? (
        <Alert>
          <AlertDescription>
            <p>If that belongs to a student, their school has been told.</p>
            <p>The school will phone your parent or guardian to check it&apos;s you, then send them a one-time code. Tell them to expect the call.</p>
            <p>If nobody calls within two days, phone the school yourself.</p>
          </AlertDescription>
        </Alert>
      ) : (
        <form method="post" onSubmit={submit} noValidate>
          <p className="text-sm text-muted-foreground">Ask your school here, also during the holidays. They will phone your parent or guardian to check it&apos;s you, then send them a one-time code.</p>
          <div className="mt-4 space-y-2">
            <Label htmlFor="help-username">Username, index number or school ID</Label>
            <Input id="help-username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="0010712-0001-26" className="h-10" value={username} onChange={(e) => (setUsername(e.target.value), setError(null))} aria-invalid={!!error} />
            {error ? <p className="text-xs text-destructive">{error}</p> : <p className="text-xs text-muted-foreground">Type whichever you know: your username, your JHS index or exam number, your Student ID, or the ID from your school&apos;s own system.</p>}
          </div>
          <div className="mt-4 space-y-2">
            <Label htmlFor="help-school">Your school&apos;s name</Label>
            <Input id="help-school" autoComplete="off" maxLength={190} className="h-10" value={school} onChange={(e) => setSchool(e.target.value)} />
            <p className="text-xs text-muted-foreground">Needed with a school ID, because another school may use the same one.</p>
          </div>
          <Button type="submit" size="lg" className="mt-4 h-10 w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            Ask my school
          </Button>
        </form>
      )}
      <LinkButton href="/activate" variant="outline" className="h-10 w-full">
        I have a code
      </LinkButton>
      <p className="text-xs text-muted-foreground">Registered only for Vacation Classes? Use the email you registered with.</p>
    </div>
  );
}
