"use client";

import { useDeferredValue, useState } from "react";
import { Loader2, ShieldCheck, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageLoading } from "@/components/api/load-state";
import { Field } from "@/components/forms/field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api/client";
import { useClearData, useClearPreview, useClearRoles, usePeopleSearch } from "@/lib/api/clear-data";
import { CLEAR_ITEMS, goesWith, withNeeds } from "@/lib/clear-items";
import { errorText } from "@/lib/errors";
import { loadState } from "@/lib/sources/load";

type Person = { id: string; name: string; role: string; school: string | null };
const labelOf = (key: string) => CLEAR_ITEMS.find((i) => i.key === key)?.label ?? key;
const people = (n: number) => (n === 1 ? `${n} account` : `${n.toLocaleString()} accounts`);
const schoolCount = (n: number) => (n === 1 ? `${n} school` : `${n.toLocaleString()} schools`);

/** The tick boxes, the people to keep, and the password before anything is deleted. */
export function ClearData() {
  const [ticked, setTicked] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [kept, setKept] = useState<Person[]>([]);
  const [asking, setAsking] = useState(false);
  const keep = { users: kept.map((p) => p.id), roles };
  const preview = useClearPreview(keep);
  const clear = useClearData();
  const state = loadState(true, preview);
  if (state.pending || state.error || !preview.data) return <PageLoading state={state} />;

  const data = preview.data;
  const needs = Object.fromEntries(data.items.map((i) => [i.key, i.needs]));
  const going = withNeeds(ticked, needs);
  const list = CLEAR_ITEMS.filter((i) => going.has(i.key));
  const busy = clear.progress !== null;
  const toggle = (key: string, on: boolean) => setTicked((t) => (on ? [...t, key] : t.filter((k) => k !== key)));

  return (
    <div className="grid max-w-3xl gap-4">
      <Alert>
        <ShieldCheck />
        <AlertTitle>What is never deleted</AlertTitle>
        <AlertDescription>Super Administrators, the audit log, countries, the catalogue of programmes and subjects, roles and permissions, and Platform Settings.</AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>What to delete</CardTitle>
          <CardDescription>Some items take others with them, because those can&apos;t stay on their own.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border-b px-2 py-2.5 text-sm font-medium">
            <Checkbox checked={ticked.length === CLEAR_ITEMS.length} disabled={busy} onCheckedChange={(on) => setTicked(on ? CLEAR_ITEMS.map((i) => i.key) : [])} />
            Select everything
          </label>
          {CLEAR_ITEMS.map((item) => {
            const from = goesWith(item.key, ticked, needs);
            const count = data.items.find((i) => i.key === item.key)?.count ?? 0;
            return (
              <label key={item.key} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-muted/50">
                <Checkbox className="mt-0.5" checked={going.has(item.key)} disabled={busy || from.length > 0} onCheckedChange={(on) => toggle(item.key, on)} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.label}</span>
                  <span className="block text-xs text-muted-foreground">{item.hint}</span>
                  {from.length > 0 && (
                    <span className="block text-xs text-destructive">
                      <span>Goes with:</span> {from.map((k, i) => (<span key={k}>{i > 0 && ", "}<span>{labelOf(k)}</span></span>))}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{count.toLocaleString()}</span>
              </label>
            );
          })}
        </CardContent>
      </Card>

      {going.has("users") && <KeepPeople roles={roles} setRoles={setRoles} kept={kept} setKept={setKept} deleted={data.users.deleted} staying={data.users.kept} busy={busy} />}

      <Card className="ring-destructive/30">
        <CardHeader>
          <CardTitle>{busy ? "Deleting" : "Ready to delete"}</CardTitle>
          <CardDescription>
            {clear.progress === "waiting"
              ? "Waiting for the server's background worker to start. You can leave this page."
              : clear.progress === "running"
                ? "This can take a few minutes. You can leave this page."
                : list.length === 0
                  ? "Tick what you want to delete."
                  : "Make a backup of the database first if you may need any of this again."}
          </CardDescription>
        </CardHeader>
        {!busy && going.has("schools") && data.schools.kept > 0 && (
          <CardContent className="text-sm">{data.schools.kept === 1 ? `${data.schools.kept} school stays, because someone you keep belongs to it or it runs Vacation Classes.` : `${data.schools.kept} schools stay, because someone you keep belongs to them or they run Vacation Classes.`}</CardContent>
        )}
        <CardFooter>
          <Button variant="destructive" disabled={busy || list.length === 0 || preview.isPlaceholderData} onClick={() => setAsking(true)}>
            {busy ? <Loader2 className="animate-spin" /> : <Trash2 />}
            {busy ? "Deleting…" : "Delete ticked data"}
          </Button>
        </CardFooter>
      </Card>

      {asking && (
        <PasswordDialog
          labels={list.map((i) => i.label)}
          accounts={going.has("users") ? data.users.deleted : null}
          schools={going.has("schools") ? data.schools.deleted : null}
          onClose={() => setAsking(false)}
          onDelete={async (password) => {
            let started = false;
            try {
              await clear.run([...going], keep, password, () => {
                started = true;
                setAsking(false);
              });
              setTicked([]);
              toast.success("The ticked data has been deleted");
            } catch (e) {
              // Before it starts, the dialog shows what's wrong beside the password.
              if (!started) throw e;
              toast.error(errorText(e, "Something went wrong and nothing was deleted. Try again."), { duration: 10_000 });
            }
          }}
        />
      )}
    </div>
  );
}

function KeepPeople({ roles, setRoles, kept, setKept, deleted, staying, busy }: { roles: string[]; setRoles: (r: string[]) => void; kept: Person[]; setKept: (p: Person[]) => void; deleted: number; staying: number; busy: boolean }) {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const found = usePeopleSearch(q);
  const all = useClearRoles();
  const results = (found.data ?? []).filter((u) => u.role.key !== "super_admin" && !kept.some((k) => k.id === u.id));
  return (
    <Card>
      <CardHeader>
        <CardTitle>People to keep</CardTitle>
        <CardDescription>Everyone else is deleted. A kept person keeps their account, but not the data you ticked.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium">Keep everyone with these roles</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(all.data ?? [])
              .filter((r) => r.key !== "super_admin")
              .map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={roles.includes(r.key)} disabled={busy} onCheckedChange={(on) => setRoles(on ? [...roles, r.key] : roles.filter((k) => k !== r.key))} />
                  {r.name}
                </label>
              ))}
          </div>
        </div>
        <div>
          <Field label="Keep these people" htmlFor="keep-search" hint="Search by name, email, username or student number.">
            <Input id="keep-search" type="search" autoComplete="off" placeholder="Search for a person" value={search} disabled={busy} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          {q.length > 1 && (
            <ul className="mt-2 divide-y rounded-lg border">
              {results.map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium" data-no-translate>{u.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      <span>{u.role.name}</span>
                      {u.school && <span data-no-translate> · {u.school.name}</span>}
                    </span>
                  </span>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setKept([...kept, { id: u.id, name: u.name, role: u.role.name, school: u.school?.name ?? null }])}>
                    Keep
                  </Button>
                </li>
              ))}
              {results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{found.isPending || found.isPlaceholderData ? "Searching…" : "Nobody else found"}</li>}
            </ul>
          )}
          {kept.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {kept.map((p) => (
                <li key={p.id} className="flex items-center gap-1 rounded-full border bg-muted py-1 pr-1 pl-3 text-sm">
                  <span data-no-translate>{p.name}</span>
                  <Button size="icon-xs" variant="ghost" disabled={busy} aria-label={`Don't keep ${p.name}`} onClick={() => setKept(kept.filter((k) => k.id !== p.id))}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="text-sm">
          <span>Will be deleted:</span> <span className="font-medium text-destructive">{people(deleted)}</span> · <span>Will be kept:</span> <span className="font-medium">{people(staying)}</span>
        </p>
      </CardContent>
    </Card>
  );
}

function PasswordDialog({ labels, accounts, schools, onClose, onDelete }: { labels: string[]; accounts: number | null; schools: number | null; onClose: () => void; onDelete: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState("");
  const [sending, setSending] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && !sending && onClose()}>
      <DialogContent>
        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            if (!password) return setProblem("Type your password.");
            setSending(true);
            onDelete(password).catch((err: unknown) => {
              setProblem((err instanceof ApiError && err.fieldErrors().password) || errorText(err, "That didn't work. Try again."));
              setSending(false);
            });
          }}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle>Delete this data for good?</DialogTitle>
            <DialogDescription>It goes for every school and can&apos;t be brought back.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-56 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
            {labels.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          {(accounts !== null || schools !== null) && (
            <p className="text-sm font-medium text-destructive">
              <span>Will be deleted:</span> {accounts !== null && <span>{people(accounts)}</span>}
              {accounts !== null && schools !== null && " · "}
              {schools !== null && <span>{schoolCount(schools)}</span>}
            </p>
          )}
          <Field label="Your password" htmlFor="clear-password" error={problem}>
            <PasswordInput id="clear-password" autoComplete="off" autoFocus value={password} disabled={sending} aria-invalid={!!problem} onChange={(e) => (setPassword(e.target.value), setProblem(""))} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={sending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={sending}>
              {sending ? "Checking…" : "Delete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
