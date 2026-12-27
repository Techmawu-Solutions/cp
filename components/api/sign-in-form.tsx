"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { destinationAfterSignIn, useCurrentUser, useSessionReady } from "@/lib/session";
import { answerChallenge, signIn, useRememberMe, type Me } from "@/lib/api/identity";
import { ApiError } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { LinkButton } from "@/components/common/link-button";

const schema = z.object({
  identifier: z.string().trim().min(1, "Enter your email, username or staff ID"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/**
 * Sign-in against the platform's server (cp spec section 10.1; cpback
 * BACKEND_PLAN.md section 7): the same names as the demo, then a code from
 * the authenticator app for accounts with two-step sign-in. No demo accounts.
 */
export function ApiSignInForm() {
  const ready = useSessionReady();
  const me = useCurrentUser();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const remember = useRememberMe();
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { identifier: "", password: "" } });

  useEffect(() => {
    if (ready && me) router.replace(destinationAfterSignIn(next, me.portal));
  }, [ready, me, next, router]);

  const signedIn = (account: Me) => {
    remember(account);
    router.replace(destinationAfterSignIn(next, account.portal));
  };

  const submit = async (v: Values) => {
    setBusy(true);
    setError(null);
    try {
      const res = await signIn(v.identifier, v.password, keep);
      if (res.status === "two_factor") {
        form.setValue("password", "");
        setChallenge(res.challenge);
      } else signedIn(res.me);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  if (challenge) {
    return (
      <TwoFactorStep
        challenge={challenge}
        onDone={signedIn}
        onExpired={(why) => {
          setChallenge(null);
          setError(why);
        }}
      />
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-sm text-muted-foreground">Use the account your school or the platform administrator gave you.</p>

      {/* Posted, here and on every form with a password or code: pressed before the page has loaded, the browser sends the form itself, and the password must not end up in the address. */}
      <form method="post" onSubmit={form.handleSubmit(submit)} className="mt-8 space-y-4" noValidate>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <Label htmlFor="identifier">Email, username, staff ID or school code</Label>
          <Input id="identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} className="h-10" aria-invalid={!!form.formState.errors.identifier} {...form.register("identifier")} />
          {form.formState.errors.identifier ? (
            <p className="text-xs text-destructive">{form.formState.errors.identifier.message}</p>
          ) : (
            <p className="text-xs text-muted-foreground">School administrators: the school’s official code (from the education ministry, or its WAEC code). Teachers: staff ID, email or platform username. Students: the username from your school, or your email.</p>
          )}
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-xs text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="h-10 pr-10" aria-invalid={!!form.formState.errors.password} {...form.register("password")} />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {form.formState.errors.password && <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={keep} onCheckedChange={(on) => setKeep(on === true)} />
          Keep me signed in on this device
        </label>
        <Button type="submit" size="lg" className="h-10 w-full" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : null}
          Sign in
        </Button>
        {usesApi("school") && (
          <LinkButton href="/activate" variant="outline" className="h-auto min-h-10 w-full whitespace-normal">
            First time here, or have a code from your school?
          </LinkButton>
        )}
      </form>
    </div>
  );
}

function TwoFactorStep({ challenge, onDone, onExpired }: { challenge: string; onDone: (me: Me) => void; onExpired: (why: string) => void }) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const answer = value.trim();
    if (!answer) return setError(useRecovery ? "Enter one of your recovery codes." : "Enter the 6-digit code.");
    setBusy(true);
    setError(null);
    try {
      onDone(await answerChallenge(challenge, useRecovery ? { recoveryCode: answer } : { code: answer.replace(/\s+/g, "") }));
    } catch (err) {
      if (err instanceof ApiError && err.code === "CHALLENGE_EXPIRED") return onExpired(err.message);
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form method="post" onSubmit={submit} noValidate>
      <h1 className="text-2xl font-semibold tracking-tight">Two-step sign-in</h1>
      <p className="mt-1 text-sm text-muted-foreground">{useRecovery ? "Enter one of the recovery codes you saved when you set up two-step sign-in. Each code works once." : "Open your authenticator app and enter the 6-digit code for Katon360 Classroom."}</p>
      <div className="mt-8 space-y-2">
        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Label htmlFor="code">{useRecovery ? "Recovery code" : "Code"}</Label>
        <Input
          id="code"
          className="h-10 tabular-nums tracking-widest"
          autoFocus
          autoComplete="one-time-code"
          inputMode={useRecovery ? "text" : "numeric"}
          maxLength={useRecovery ? 32 : 7}
          value={value}
          onChange={(e) => (setValue(e.target.value), setError(null))}
          aria-invalid={!!error}
        />
      </div>
      <Button type="submit" size="lg" className="mt-4 h-10 w-full" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : null}
        Continue
      </Button>
      <Button type="button" variant="ghost" className="mt-3 w-full" onClick={() => (setUseRecovery((r) => !r), setValue(""), setError(null))}>
        {useRecovery ? "Use a code from the app instead" : "Lost your phone? Use a recovery code"}
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => onExpired("")}>
        <ArrowLeft /> Back to sign in
      </Button>
    </form>
  );
}
