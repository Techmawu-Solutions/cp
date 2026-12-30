"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LinkButton } from "@/components/common/link-button";
import { CodeInput } from "@/components/forms/code-input";
import { newPasswordProblem, typedCode } from "@/lib/activation";
import { useActivationSource } from "@/lib/sources/activation";
import { useHydrated } from "@/lib/store";
import { useTypedEarly } from "@/lib/use-typed-early";

/**
 * First sign-in, or a new password, with a code from the school (spec section 10.1): username and one-time
 * code, then the student's own password.
 */
export default function ActivatePage() {
  const source = useActivationSource();
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [who, setWho] = useState<{ firstName: string; pin: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useTypedEarly(["slip-username", "slip-code"], ([name, slip]) => {
    setUsername(name!);
    setCode(typedCode(slip!));
  });

  // The slip's QR code carries both after the "#"; they are cleared from the address bar once read.
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    if (!p.get("u") || !p.get("c")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fragment is only known in the browser
    setUsername(p.get("u")!);
    setCode(typedCode(p.get("c")!));
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !code.trim()) return setError("Enter the username and code from your slip.");
    setBusy(true);
    const res = await source.check(username, code);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setError(null);
    setWho(res);
  };

  const finish = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = newPasswordProblem(password, !!who?.pin);
    if (problem) return setError(problem);
    if (password !== confirm) return setError("Passwords don't match");
    setBusy(true);
    const res = await source.finish(username, code, password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.replace(res.next);
  };

  const problem = error && (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  );

  if (who)
    return (
      <form method="post" onSubmit={finish} noValidate>
        <h1 className="text-2xl font-semibold tracking-tight">{`Hello, ${who.firstName}`}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Choose a password you will remember. You will use it with your username from now on.</p>
        <div className="mt-8 space-y-4">
          {problem}
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <PasswordInput id="new-password" autoComplete="new-password" className="h-10" autoFocus value={password} onChange={(e) => (setPassword(e.target.value), setError(null))} />
            <p className="text-xs text-muted-foreground">{who.pin ? "At least 6 letters or numbers. A number only you know is fine." : "At least 8 characters, with a letter and a number."}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Type it again</Label>
            <PasswordInput id="confirm-password" autoComplete="new-password" className="h-10" value={confirm} onChange={(e) => (setConfirm(e.target.value), setError(null))} />
          </div>
        </div>
        <Button type="submit" size="lg" className="mt-6 h-10 w-full" disabled={busy}>
          Save and sign in
        </Button>
      </form>
    );

  return (
    <form method="post" onSubmit={check} noValidate>
      <h1 className="text-2xl font-semibold tracking-tight">Use a code from your school</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter the username and one-time code on the sign-in slip from your school, or in the text message you or your guardian received.</p>
      <div className="mt-8 space-y-4">
        {problem}
        <div className="space-y-2">
          <Label htmlFor="slip-username">Username</Label>
          <Input id="slip-username" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="0010712-0001-26" className="h-10" value={username} onChange={(e) => (setUsername(e.target.value), setError(null))} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="slip-code">One-time code</Label>
          <CodeInput id="slip-code" autoComplete="one-time-code" className="h-10" value={code} onChange={(v) => (setCode(v), setError(null))} />
        </div>
      </div>
      <Button type="submit" size="lg" className="mt-6 h-10 w-full" disabled={!hydrated || busy}>
        {!hydrated || busy ? <Loader2 className="animate-spin" /> : null}
        Continue
      </Button>
      <LinkButton href="/login" variant="ghost" className="mt-3 w-full">
        <ArrowLeft /> Back to sign in
      </LinkButton>
    </form>
  );
}
