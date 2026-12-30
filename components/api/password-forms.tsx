"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LinkButton } from "@/components/common/link-button";
import { ForgotPasswordChoice } from "@/components/common/password-help";
import { forgotPassword, resetPassword } from "@/lib/api/identity";
import { ApiError } from "@/lib/api/client";
import { useAddressQuery } from "@/lib/use-address";
import { useReady } from "@/lib/use-ready";
import { useTypedEarly } from "@/lib/use-typed-early";

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/** "Forgot your password?" on the server: the same answer whether or not the email has an account. */
export function ApiForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = useReady();
  useTypedEarly(["email"], ([typed]) => setEmail(typed!));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    setError(null);
    try {
      await forgotPassword(email.trim());
      setSent(email.trim());
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-emerald-500/10">
          <MailCheck className="size-6 text-emerald-600" />
        </div>
        <h1 className="text-2xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-muted-foreground">If an account exists for {sent}, we&apos;ve sent a link to reset the password. The link expires in 60 minutes.</p>
        <LinkButton href="/login" variant="ghost" className="mt-6">
          <ArrowLeft /> Back to sign in
        </LinkButton>
      </div>
    );
  }

  return (
    <ForgotPasswordChoice
      emailForm={
        <form method="post" onSubmit={submit} noValidate className="mt-6">
          <p className="text-sm text-muted-foreground">Enter your email and we&apos;ll send you a link to reset it.</p>
          <div className="mt-4 space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" className="h-10" value={email} onChange={(e) => (setEmail(e.target.value), setError(null))} aria-invalid={!!error} />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
          <Button type="submit" size="lg" className="mt-4 h-10 w-full" disabled={busy || !loaded}>
            {busy || !loaded ? <Loader2 className="animate-spin" /> : null}
            Send reset link
          </Button>
        </form>
      }
    />
  );
}

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").regex(/[0-9]/, "Include at least one number").regex(/[A-Za-z]/, "Include at least one letter"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

/** The link from a reset email or an invitation (cpback Notifications/PasswordLink): token, email, and invited=1 for a first password. */
export function ApiResetPassword() {
  // Null until the code runs: the form shows by then, in words that suit a first password as well as a new one.
  const link = useAddressQuery();
  const token = link?.get("token");
  const email = link?.get("email");
  const invited = !link || link.get("invited") === "1";
  const router = useRouter();
  // No default values: an empty one would erase what was typed before the page's code arrived.
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (link && (!token || !email)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Link invalid</h1>
        <p className="mt-2 text-sm text-muted-foreground">This link is incomplete. Open it again from the email, or ask for a new one.</p>
        <LinkButton href="/forgot-password" className="mt-6">
          Request a new link
        </LinkButton>
      </div>
    );
  }

  return (
    <form method="post"
      noValidate
      onSubmit={form.handleSubmit(async (v) => {
        if (!token || !email) return;
        setError(null);
        try {
          await resetPassword({ email, token, password: v.password });
          setDone(true);
          toast.success(invited ? "Password set. Sign in to get started." : "Password updated. Sign in with your new password.");
          setTimeout(() => router.push("/login"), 900);
        } catch (e) {
          const field = e instanceof ApiError ? e.fieldErrors().password : undefined;
          if (field) form.setError("password", { message: field });
          else setError(message(e));
        }
      })}
    >
      <h1 className="text-2xl font-semibold tracking-tight">{invited ? "Set your password" : "Choose a new password"}</h1>
      <p className="mt-1 min-h-5 text-sm text-muted-foreground">{email && <>for {email}</>}</p>
      {error && (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>
            {error}{" "}
            <a href="/forgot-password" className="underline">
              Request a new link
            </a>
          </AlertDescription>
        </Alert>
      )}
      {done && (
        <Alert className="mt-6">
          <AlertDescription>{invited ? "Password set — redirecting to sign in…" : "Password updated — redirecting to sign in…"}</AlertDescription>
        </Alert>
      )}
      <div className="mt-8 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">{invited ? "Password" : "New password"}</Label>
          <PasswordInput id="password" autoComplete="new-password" className="h-10" {...form.register("password")} aria-invalid={!!form.formState.errors.password} />
          {form.formState.errors.password ? <p className="text-xs text-destructive">{form.formState.errors.password.message}</p> : <p className="text-xs text-muted-foreground">At least 8 characters, with a letter and a number.</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">{invited ? "Confirm password" : "Confirm new password"}</Label>
          <PasswordInput id="confirm" autoComplete="new-password" className="h-10" {...form.register("confirm")} aria-invalid={!!form.formState.errors.confirm} />
          {form.formState.errors.confirm && <p className="text-xs text-destructive">{form.formState.errors.confirm.message}</p>}
        </div>
      </div>
      <Button type="submit" size="lg" className="mt-6 h-10 w-full" disabled={!link || done || form.formState.isSubmitting}>
        {!link || form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : null}
        {invited ? "Set password" : "Update password"}
      </Button>
    </form>
  );
}
