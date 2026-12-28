"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Copy, Download, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { LinkButton } from "@/components/common/link-button";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { PORTAL_HOME, useCurrentUser, useSessionReady } from "@/lib/session";
import { API_MODE } from "@/lib/api/mode";
import { ApiError } from "@/lib/api/client";
import { confirmTwoFactor, ME_KEY, signOut, startTwoFactor } from "@/lib/api/identity";

/**
 * Turning on two-step sign-in (cpback BACKEND_PLAN.md section 7): required
 * for the Super Administrator and Country Administrators, optional for
 * everyone else. An authenticator app, then ten one-time recovery codes.
 */
export default function TwoFactorPage() {
  if (!API_MODE) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Two-step sign-in</h1>
        <p className="mt-2 text-sm text-muted-foreground">The prototype&apos;s demo accounts don&apos;t use two-step sign-in.</p>
        <LinkButton href="/login" className="mt-6">
          Back to sign in
        </LinkButton>
      </div>
    );
  }
  return <SetUp />;
}

const message = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

function SetUp() {
  const ready = useSessionReady();
  const me = useCurrentUser();
  const router = useRouter();
  const queries = useQueryClient();
  const [password, setPassword] = useState("");
  const [secret, setSecret] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && !me) router.replace("/login?next=/two-factor");
  }, [ready, me, router]);

  if (!ready || !me) return <FullPageLoader />;
  const home = PORTAL_HOME[me.portal];
  const required = !!me.twoFactor?.required;

  const run = async (step: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await step();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = () =>
    signOut(queries)
      .catch(() => undefined)
      .finally(() => router.replace("/login"));

  if (codes) {
    const text = codes.join("\n");
    return (
      <div>
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-emerald-500/10">
          <CheckCircle2 className="size-6 text-emerald-600" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Two-step sign-in is on</h1>
        <p className="mt-2 text-sm text-muted-foreground">Save these recovery codes somewhere safe, away from your phone. If you lose the phone, each code lets you sign in once. They won&apos;t be shown again.</p>
        <ul className="mt-6 grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-4 tabular-nums text-sm">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Recovery codes copied"))}>
            <Copy /> Copy
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([`Katon360 Classroom recovery codes for ${me.user.email ?? me.user.username}\n\n${text}\n`], { type: "text/plain" }));
              a.download = "katon360-recovery-codes.txt";
              a.click();
              URL.revokeObjectURL(a.href);
            }}
          >
            <Download /> Download
          </Button>
        </div>
        <Button size="lg" className="mt-8 h-10 w-full" onClick={() => router.replace(home)}>
          I&apos;ve saved them, continue
        </Button>
      </div>
    );
  }

  if (me.twoFactor?.enabled) {
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Two-step sign-in is on</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your account already asks for a code from your authenticator app when you sign in.</p>
        <LinkButton href={home} className="mt-6">
          Continue
        </LinkButton>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Turn on two-step sign-in</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {required ? "Platform administrators sign in with a password and a code from an authenticator app on their phone. Set it up now to continue." : "Each sign-in will ask for your password and a code from an authenticator app on your phone."}
      </p>
      {error && (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!secret ? (
        <form method="post" className="mt-8 space-y-4" noValidate onSubmit={(e) => (e.preventDefault(), run(async () => setSecret(await startTwoFactor(password))))}>
          <div className="space-y-2">
            <Label htmlFor="password">Your password</Label>
            <PasswordInput id="password" autoComplete="current-password" className="h-10" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="text-xs text-muted-foreground">To check it&apos;s you before the set-up starts.</p>
          </div>
          <Button type="submit" size="lg" className="h-10 w-full" disabled={busy || !password}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            Start set-up
          </Button>
        </form>
      ) : (
        <form method="post"
          className="mt-8 space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const recovery = await confirmTwoFactor(code.replace(/\s+/g, ""));
              setCodes(recovery);
              await queries.invalidateQueries({ queryKey: ME_KEY });
            });
          }}
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Open an authenticator app, such as Google Authenticator or Microsoft Authenticator.</li>
            <li>Scan this code, or type the key below.</li>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>
          <div className="flex justify-center rounded-lg border bg-white p-4">
            <QRCodeSVG value={secret.otpauth_uri} size={176} aria-label="Code to scan with the authenticator app" />
          </div>
          <p className="text-center tabular-nums text-sm tracking-wider break-all select-all">{secret.secret.replace(/(.{4})/g, "$1 ").trim()}</p>
          <div className="space-y-2">
            <Label htmlFor="code">Code from the app</Label>
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="h-10 tabular-nums tracking-widest" value={code} onChange={(e) => (setCode(e.target.value), setError(null))} />
          </div>
          <Button type="submit" size="lg" className="h-10 w-full" disabled={busy || code.trim().length < 6}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            Turn on
          </Button>
        </form>
      )}

      {required ? (
        <Button variant="ghost" className="mt-3 w-full" onClick={leave}>
          <LogOut /> Sign out
        </Button>
      ) : (
        <LinkButton href={home} variant="ghost" className="mt-3 w-full">
          Not now
        </LinkButton>
      )}
    </div>
  );
}
