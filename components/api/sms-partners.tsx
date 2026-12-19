"use client";

import { useState } from "react";
import { toast } from "sonner";
import { MessageSquareText, Pencil, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { ApiError } from "@/lib/api/client";
import { useSmsProviders, type CountrySms, type SmsDriverInfo, type SmsProviderBody } from "@/lib/api/sms-providers";
import { loadState } from "@/lib/sources/load";

const problem = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

/**
 * Each country's SMS partner (Platform Settings): Arkesel in one country,
 * Twilio or another partner in the next. A country with none set records its
 * texts as not sent. Keys are kept encrypted and never shown again; only
 * their last four characters, so you can tell which is saved.
 */
export function SmsPartners() {
  const { query, save, test } = useSmsProviders();
  const [editing, setEditing] = useState<CountrySms | null>(null);
  const [testing, setTesting] = useState<CountrySms | null>(null);
  const state = loadState(true, query);
  const drivers = query.data?.meta.drivers ?? [];
  const label = (key: string) => drivers.find((d) => d.key === key)?.label ?? key;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareText className="size-4" /> Text messages (SMS)
        </CardTitle>
        <CardDescription>Each country sends texts through its own SMS partner. A country with no partner keeps its texts in the SMS Log as not sent.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {state.pending || state.error ? (
          <PageLoading state={state} />
        ) : (
          (query.data?.data ?? []).map((row) => (
            <div key={row.country.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{row.country.name}</p>
                <p className="text-xs text-muted-foreground">{row.provider ? `${label(row.provider.driver)} · ${row.provider.sender_id}` : "No SMS partner"}</p>
              </div>
              {row.provider ? <Badge variant={row.provider.enabled ? "secondary" : "outline"}>{row.provider.enabled ? "On" : "Off"}</Badge> : <Badge variant="outline">Not set up</Badge>}
              <div className="flex gap-2">
                {row.provider && (
                  <Button variant="outline" size="sm" onClick={() => setTesting(row)}>
                    <Send /> Send a test
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => setEditing(row)}>
                  <Pencil /> {row.provider ? "Change" : "Set up"}
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          {editing && (
            <PartnerForm
              key={editing.country.id}
              row={editing}
              drivers={drivers}
              saving={save.isPending}
              onSave={(body) =>
                save.mutate(
                  // The generated type reads the keys object as a list; the server takes a map of key name to value.
                  { country: editing.country.id, body: body as unknown as SmsProviderBody },
                  {
                    onSuccess: () => {
                      toast.success(`${editing.country.name}'s SMS partner saved`);
                      setEditing(null);
                    },
                    onError: (e) => toast.error(problem(e)),
                  },
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!testing} onOpenChange={(o) => !o && setTesting(null)}>
        <DialogContent className="sm:max-w-md">
          {testing && (
            <TestForm
              row={testing}
              sending={test.isPending}
              onSend={(phone) =>
                test.mutate(
                  { country: testing.country.id, phone },
                  {
                    onSuccess: () => {
                      toast.success("Test text sent", { description: phone });
                      setTesting(null);
                    },
                    onError: (e) => toast.error(problem(e)),
                  },
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function PartnerForm({
  row,
  drivers,
  saving,
  onSave,
}: {
  row: CountrySms;
  drivers: SmsDriverInfo[];
  saving: boolean;
  onSave: (body: { driver: string; sender_id: string; base_url: string | null; enabled: boolean; credentials: Record<string, string> }) => void;
}) {
  const saved = row.provider;
  const [driver, setDriver] = useState(saved?.driver ?? drivers[0]?.key ?? "");
  const [sender, setSender] = useState(saved?.sender_id ?? "");
  const [baseUrl, setBaseUrl] = useState(saved?.base_url ?? "");
  const [enabled, setEnabled] = useState(saved?.enabled ?? true);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const spec = drivers.find((d) => d.key === driver);
  // Keys stay saved only while the partner stays the same.
  const hint = (key: string) => (saved?.driver === driver ? (saved.keys[key] ?? null) : null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ driver, sender_id: sender.trim(), base_url: spec?.base_url && baseUrl.trim() ? baseUrl.trim() : null, enabled, credentials: keys });
      }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle>{`${row.country.name}'s SMS partner`}</DialogTitle>
        <DialogDescription>{`Texts to guardians at ${row.country.name}'s schools go through this partner.`}</DialogDescription>
      </DialogHeader>
      <Field label="Partner">
        <AppSelect value={driver} onChange={(v) => setDriver(v)} options={drivers.map((d) => ({ value: d.key, label: d.label }))} />
      </Field>
      <Field label="Sender" htmlFor="sms-sender" hint={spec?.sender}>
        <Input id="sms-sender" value={sender} onChange={(e) => setSender(e.target.value)} maxLength={20} required />
      </Field>
      {spec?.base_url && (
        <Field label="Gateway address" htmlFor="sms-url" hint="Leave empty for the partner's own address. Fill in for a gateway with the same API.">
          <Input id="sms-url" type="url" placeholder="https://" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </Field>
      )}
      {spec?.keys.map((k) => (
        <Field key={k.key} label={k.label} htmlFor={`sms-${k.key}`} hint={hint(k.key) ? `Saved, ending ${hint(k.key)}. Leave empty to keep it.` : undefined}>
          <Input id={`sms-${k.key}`} type="password" autoComplete="off" value={keys[k.key] ?? ""} onChange={(e) => setKeys((all) => ({ ...all, [k.key]: e.target.value }))} required={!hint(k.key)} />
        </Field>
      ))}
      <label className="flex items-center justify-between gap-4">
        <span>
          <span className="block text-sm font-medium">Send texts</span>
          <span className="text-xs text-muted-foreground">When off, texts are kept in the SMS Log as not sent.</span>
        </span>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </label>
      <DialogFooter>
        <Button type="submit" disabled={saving || !driver || !sender.trim()}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function TestForm({ row, sending, onSend }: { row: CountrySms; sending: boolean; onSend: (phone: string) => void }) {
  const [phone, setPhone] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSend(phone.trim());
      }}
      className="grid gap-4"
    >
      <DialogHeader>
        <DialogTitle>Send a test text</DialogTitle>
        <DialogDescription>{`A short text through ${row.country.name}'s SMS partner, to check its keys and sender. It is not kept in the SMS Log.`}</DialogDescription>
      </DialogHeader>
      <Field label="Phone number" htmlFor="sms-test-phone">
        <Input id="sms-test-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={sending || !phone.trim()}>
          {sending ? "Sending…" : "Send"}
        </Button>
      </DialogFooter>
    </form>
  );
}
