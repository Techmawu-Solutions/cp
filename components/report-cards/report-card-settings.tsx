"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useReportCardSettings, type ReportCardSettings } from "@/lib/api/report-cards";
import { useTenant } from "@/lib/session";
import { errorText } from "@/lib/errors";

/** School Settings → Report cards (spec section 38.3): the class share, positions and the pass mark for certificates. */
export function ReportCardSettingsCard() {
  const { schoolId } = useTenant();
  const { query, save } = useReportCardSettings(schoolId);
  if (!query.data) return null;
  return <SettingsForm key={query.dataUpdatedAt} data={query.data} save={save} />;
}

function SettingsForm({ data, save }: { data: ReportCardSettings; save: (body: Partial<ReportCardSettings>) => Promise<ReportCardSettings> }) {
  const [share, setShare] = useState(data.class_share);
  const [positions, setPositions] = useState(data.show_positions);
  const [pass, setPass] = useState(data.certificate_pass_mark == null ? "" : String(data.certificate_pass_mark));
  const [busy, setBusy] = useState(false);

  const passMark = pass.trim() === "" ? null : Number(pass);
  const changed = share !== data.class_share || positions !== data.show_positions || passMark !== data.certificate_pass_mark;
  const submit = () => {
    setBusy(true);
    save({ class_share: share, show_positions: positions, certificate_pass_mark: passMark })
      .then(() => toast.success("Report card settings saved"))
      .catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))
      .finally(() => setBusy(false));
  };

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Report cards</CardTitle>
        <CardDescription>How terminal reports add up. Cards already published keep the figures they were published with.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="rc-share">Class work share (%)</Label>
            <Input id="rc-share" type="number" min={0} max={100} step={5} value={share} onChange={(e) => setShare(Math.max(0, Math.min(100, Math.round(Number(e.target.value) / 5) * 5)))} />
            <p className="text-xs text-muted-foreground">{`Class work counts for ${share}% and the exam for ${100 - share}%.`}</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="rc-pass">Pass mark for course certificates (%)</Label>
            <Input id="rc-pass" type="number" min={1} max={100} value={pass} onChange={(e) => setPass(e.target.value)} placeholder="None: finishing every lesson is enough" />
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <Switch checked={positions} onCheckedChange={setPositions} />
          <span>Show positions in class and in each subject</span>
        </label>
        <Button onClick={submit} disabled={busy || !changed || (passMark != null && (!Number.isInteger(passMark) || passMark < 1 || passMark > 100))}>
          Save
        </Button>
      </CardContent>
    </Card>
  );
}
