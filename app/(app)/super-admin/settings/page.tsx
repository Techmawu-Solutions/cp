"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LinkButton } from "@/components/common/link-button";
import { PageHeader } from "@/components/common/page-header";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { KatonAiStatus } from "@/components/api/katon-ai-status";
import { SmsPartners } from "@/components/api/sms-partners";
import { RequirePermission } from "@/components/layout/app-shell";
import { ApiError } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { useServerPlatformSettings, type EditableSettings } from "@/lib/api/platform-settings";
import { loadState } from "@/lib/sources/load";
import { DEFAULT_CLASS_CAPACITY_LIMIT, DEFAULT_VACATION_CLASS_CAPACITY_LIMIT } from "@/lib/sources/platform";
import { useStore } from "@/lib/store";

/** Platform Settings (spec section 4): defaults and limits for every school, the platform administrator's only. */
export default function PlatformSettingsPage() {
  return (
    <RequirePermission perm="schools.update">
      <PageHeader title="Platform Settings" description="Defaults and limits that apply to every school." breadcrumbs={[{ label: "System" }, { label: "Settings" }]} />
      {usesApi("schools") ? <ServerSettings /> : <DemoSettings />}
    </RequirePermission>
  );
}

function ServerSettings() {
  const { query, save } = useServerPlatformSettings();
  const state = loadState(true, query);
  if (state.pending || state.error || !query.data) return <PageLoading state={state} />;
  const saved = query.data;
  return (
    <>
      <SettingsForm
        // A fresh draft whenever the saved settings change.
        key={JSON.stringify(saved)}
        settings={saved}
        saving={save.isPending}
        onSave={(draft) =>
          save.mutate(
            { before: saved, after: draft },
            {
              onSuccess: () => toast.success("Settings saved"),
              onError: (e) => toast.error(e instanceof ApiError ? e.message : "Something went wrong. Try again."),
            },
          )
        }
      />
      <div className="mt-4 max-w-3xl space-y-4">
        <KatonAiStatus />
        <SmsPartners />
        <Card className="ring-destructive/30">
          <CardHeader>
            <CardTitle>Clear data</CardTitle>
            <CardDescription>Choose what to delete: lessons, grades, messages, users, schools and more. You choose who to keep, and your password is needed.</CardDescription>
          </CardHeader>
          <CardFooter>
            <LinkButton href="/super-admin/clear-data" variant="destructive">
              <Trash2 /> Clear data
            </LinkButton>
          </CardFooter>
        </Card>
      </div>
    </>
  );
}

function DemoSettings() {
  const settings = useStore((s) => s.settings);
  const [resetOpen, setResetOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <SettingsForm
        key={JSON.stringify(settings)}
        settings={settings}
        saving={false}
        onSave={(draft) => {
          const st = useStore.getState();
          st.updateSettings(draft);
          st.audit({ schoolId: null, action: "Platform settings updated", target: changedKeys(settings, draft).join(", "), category: "system" });
          toast.success("Settings saved");
        }}
      />
      <Card className="mt-4 max-w-3xl ring-destructive/30">
        <CardHeader>
          <CardTitle>Prototype data</CardTitle>
          <CardDescription>All data in this prototype lives in your browser. Resetting restores the original demo schools and signs you out.</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button variant="destructive" onClick={() => setResetOpen(true)}>
            Reset demo data
          </Button>
        </CardFooter>
      </Card>
      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset all demo data?"
        description="Every change you've made in this browser will be discarded."
        destructive
        confirmLabel="Reset"
        onConfirm={() => {
          useStore.getState().resetDemo();
          router.push("/login");
        }}
      />
    </>
  );
}

const changedKeys = (before: EditableSettings, after: EditableSettings) => (Object.keys(after) as (keyof EditableSettings)[]).filter((k) => after[k] !== before[k]);

function SettingsForm({ settings, saving, onSave }: { settings: EditableSettings; saving: boolean; onSave: (draft: EditableSettings) => void }) {
  const [draft, setDraft] = useState<EditableSettings>(settings);
  const set = <K extends keyof EditableSettings>(k: K, v: EditableSettings[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const dirty = changedKeys(settings, draft).length > 0;

  return (
    <div className="grid max-w-3xl gap-4">
      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Platform name" htmlFor="pn">
            <Input id="pn" value={draft.platformName} onChange={(e) => set("platformName", e.target.value)} />
          </Field>
          <Field label="Support email" htmlFor="se">
            <Input id="se" type="email" value={draft.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Content & storage</CardTitle>
          <CardDescription>Video is processed and stored by the video provider, not the web frontend.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Maximum upload size (MB)" htmlFor="mu">
            <Input id="mu" numeric="integer" min={1} max={2048} value={draft.maxUploadMb} onChange={(e) => set("maxUploadMb", Number(e.target.value))} />
          </Field>
          <Field label="Recording retention (days)" htmlFor="rr">
            <Input id="rr" numeric="integer" min={30} max={3650} value={draft.recordingRetentionDays} onChange={(e) => set("recordingRetentionDays", Number(e.target.value))} />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Class sizes</CardTitle>
          <CardDescription>The largest capacity a class can be given. Classes already above a lowered limit keep their size.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Largest class at a school" htmlFor="mcc">
            <Input id="mcc" numeric="integer" min={1} max={100000} value={draft.maxClassCapacity ?? DEFAULT_CLASS_CAPACITY_LIMIT} onChange={(e) => set("maxClassCapacity", Number(e.target.value))} />
          </Field>
          <Field label="Largest Vacation Class" htmlFor="mvc" hint="Vacation Classes are taught online to students from many schools.">
            <Input id="mvc" numeric="integer" min={1} max={100000} value={draft.maxVacationClassCapacity ?? DEFAULT_VACATION_CLASS_CAPACITY_LIMIT} onChange={(e) => set("maxVacationClassCapacity", Number(e.target.value))} />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Access</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">Allow self-registration</span>
              <span className="text-xs text-muted-foreground">Students can create their own accounts with a school code.</span>
            </span>
            <Switch checked={draft.allowSelfRegistration} onCheckedChange={(v) => set("allowSelfRegistration", v)} />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">Maintenance mode</span>
              <span className="text-xs text-muted-foreground">Shows a maintenance banner to all non-admin users.</span>
            </span>
            <Switch checked={draft.maintenanceMode} onCheckedChange={(v) => set("maintenanceMode", v)} />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-medium">Katon360 Classroom Open recommendations</span>
              <span className="text-xs text-muted-foreground">Students see free courses from Katon360 Classroom Open matched to their subjects. Only subjects and year group are shared — never who the student is.</span>
            </span>
            <Switch checked={draft.moocRecommendations !== false} onCheckedChange={(v) => set("moocRecommendations", v)} />
          </label>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="outline" disabled={!dirty || saving} onClick={() => setDraft(settings)}>
            Discard
          </Button>
          <Button disabled={!dirty || saving} onClick={() => onSave(draft)}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
