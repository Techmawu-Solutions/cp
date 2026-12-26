"use client";

import { useState } from "react";
import { ArrowLeft, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { LinkButton } from "@/components/common/link-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { usePasswordHelp, useSchoolChoices, type SchoolChoices } from "@/lib/sources/password-help";
import { cn } from "@/lib/utils";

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
  const [country, setCountry] = useState<string | null>(null);
  const [schoolId, setSchoolId] = useState("");
  const choices = useSchoolChoices(country);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId) return setError("Choose your school first.");
    if (!username.trim()) return setError("Enter your username or one of your numbers.");
    setBusy(true);
    const problem = await ask(username.trim(), schoolId);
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
          {choices.countries.length > 1 && (
            <div className="mt-4 space-y-2">
              <Label htmlFor="help-country">Country</Label>
              <Select items={Object.fromEntries(choices.countries.map((c) => [c.code, c.name]))} value={choices.country ?? ""} onValueChange={(v) => (setCountry(String(v)), setSchoolId(""), setError(null))}>
                <SelectTrigger id="help-country" className="h-10 w-full">
                  <SelectValue placeholder="Choose your country" />
                </SelectTrigger>
                <SelectContent>
                  {choices.countries.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="mt-4 space-y-2">
            <Label htmlFor="help-school">Your school</Label>
            <SchoolField choices={choices} value={schoolId} onChange={(id) => (setSchoolId(id), setError(null))} />
            {choices.failed ? <p className="text-xs text-destructive">The list of schools couldn&apos;t be loaded. Check your connection and try again.</p> : <p className="text-xs text-muted-foreground">Not in the list? Then your school doesn&apos;t use Katon360 Classroom yet, and can&apos;t give you a code.</p>}
          </div>
          <div className="mt-4 space-y-2">
            <Label htmlFor="help-username">Username, index number or school ID</Label>
            <Input id="help-username" disabled={!schoolId} autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="0010712-0001-26" className="h-10" value={username} onChange={(e) => (setUsername(e.target.value), setError(null))} aria-invalid={!!error} />
            {error ? <p className="text-xs text-destructive">{error}</p> : <p className="text-xs text-muted-foreground">Type whichever you know: your username, your JHS index or exam number, your Student ID, or the ID from your school&apos;s own system.</p>}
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

/** The school is chosen before the number, so a number is only ever looked up in one school. */
function SchoolField({ choices, value, onChange }: { choices: SchoolChoices; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const chosen = choices.schools.find((s) => s.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={choices.loading || !choices.schools.length}
        render={
          <button
            id="help-school"
            type="button"
            className="flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
          />
        }
      >
        {chosen ? (
          <span className="truncate" data-no-translate>
            {chosen.name}
          </span>
        ) : (
          <span className="truncate text-muted-foreground">Choose your school</span>
        )}
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-(--anchor-width) p-0" align="start">
        <Command>
          <CommandInput placeholder="Type your school's name or town…" />
          <CommandList>
            <CommandEmpty>No school found.</CommandEmpty>
            <CommandGroup>
              {choices.schools.map((s) => (
                <CommandItem
                  key={s.id}
                  value={`${s.name} ${s.place} ${s.id}`}
                  onSelect={() => {
                    onChange(s.id);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("size-4", s.id === value ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0 flex-1" data-no-translate>
                    <span className="block break-words">{s.name}</span>
                    <span className="block text-xs text-muted-foreground">{s.place}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
