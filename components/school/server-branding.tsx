"use client";

import { useRef, useState } from "react";
import { ImageUp, PenLine, Stamp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageLoading } from "@/components/api/load-state";
import { BrandingSettings } from "@/components/school/branding-settings";
import { SignaturePad } from "@/components/common/signature-pad";
import { useServerBranding, type BrandingPictureKind, type ServerBranding } from "@/lib/api/branding";
import { imageToDataUrl } from "@/lib/images";
import { loadState } from "@/lib/sources/load";
import type { School } from "@/lib/types";
import { errorText } from "@/lib/errors";
import { HEAD_TITLES, VACATION_SIGNER_TITLES } from "@/lib/school-meta";

/**
 * School Settings → Branding and who signs documents, on the platform's server
 * (spec section 5.3). The logo and colours show for everyone in the school;
 * the head's name, title, signature and stamp go on report cards and
 * certificates.
 */
export function ServerBrandingSettings({ school }: { school: School }) {
  const branding = useServerBranding(school.id);
  const data = branding.query.data;
  if (!data) return <PageLoading state={loadState(true, branding.query)} />;
  return (
    <>
      <BrandingSettings
        key={`${school.id}-${data.logo?.url ?? ""}`}
        school={{ ...school, logoUrl: data.logo?.url ?? undefined, branding: { primary: data.primary ?? undefined, sidebar: data.sidebar ?? undefined } }}
        backend={{
          save: async ({ logo, logoChanged, primary, sidebar }) => {
            if (logoChanged) {
              if (logo) await branding.putPicture("logo", logo);
              else await branding.removePicture("logo");
            }
            await branding.saveDetails({ primary, sidebar });
          },
        }}
      />
      {school.kind === "vacation" ? <VacationSigningSettings data={data} save={branding} /> : <SigningSettings data={data} save={branding} />}
    </>
  );
}

/**
 * Vacation Classes have no head of school or staff list to choose from, so the
 * signer's name and title are typed (spec section 49.1.1).
 */
function VacationSigningSettings({ data, save }: { data: ServerBranding; save: ReturnType<typeof useServerBranding> }) {
  const [name, setName] = useState(data.head_name ?? "");
  const [title, setTitle] = useState(data.head_title ?? "");
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const changed = name.trim() !== (data.head_name ?? "") || title.trim() !== (data.head_title ?? "");
  const run = (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    work()
      .then(() => toast.success(done))
      .catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))
      .finally(() => setBusy(false));
  };
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenLine className="size-4" /> Who signs your documents
        </CardTitle>
        <CardDescription>Type the name and title to print on Vacation Classes report cards and certificates, with the signature and logo below. They don&apos;t have to be someone with an account here.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="signer-name">Signed by</Label>
            <Input id="signer-name" value={name} maxLength={120} placeholder="Full name" onChange={(e) => setName(e.target.value)} data-no-translate />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="signer-title">Title</Label>
            <Input id="signer-title" value={title} maxLength={60} list="signer-titles" placeholder="Vacation Classes Coordinator" onChange={(e) => setTitle(e.target.value)} />
            <datalist id="signer-titles">
              {VACATION_SIGNER_TITLES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        </div>
        <div>
          <Button disabled={!changed || busy || !name.trim()} onClick={() => run(() => save.saveDetails({ head_user_id: null, head_name: name.trim(), head_title: title.trim() || null }), "Saved")}>
            Save name and title
          </Button>
        </div>
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <PictureField kind="signature" label="Signature" icon={PenLine} picture={data.signature} busy={busy} run={run} save={save} hint="Upload a picture, or sign here. The drawing is saved as the signature." extra={
            <div className="space-y-2">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setSigning((v) => !v)}>
                {signing ? "Hide signing pad" : "Sign digitally"}
              </Button>
              {signing && (
                <SignaturePad
                  disabled={busy}
                  onSave={(image) =>
                    run(async () => {
                      await save.putPicture("signature", image);
                      setSigning(false);
                    }, "Signature saved")
                  }
                />
              )}
            </div>
          } />
          {/* Vacation Classes have no school stamp: their logo is printed in its place (spec section 49.1.1). */}
          <PictureField kind="stamp" label="Vacation Classes logo" icon={ImageUp} picture={data.stamp} busy={busy} run={run} save={save} hint="Printed at the top of Vacation Classes report cards, certificates and receipts. With none here, the logo under Branding is used. A PNG with a clear background prints best." />
        </div>
      </CardContent>
    </Card>
  );
}

function SigningSettings({ data, save }: { data: ServerBranding; save: ReturnType<typeof useServerBranding> }) {
  const staff = "staff" in data && Array.isArray(data.staff) ? data.staff : [];
  const [headId, setHeadId] = useState(("head_user_id" in data ? data.head_user_id : null) ?? "");
  const [title, setTitle] = useState(data.head_title ?? "");
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const chosen = staff.find((s) => s.id === headId);
  const changed = (headId || "") !== (("head_user_id" in data ? data.head_user_id : null) ?? "") || title.trim() !== (data.head_title ?? "");
  const run = (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    work()
      .then(() => toast.success(done))
      .catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))
      .finally(() => setBusy(false));
  };
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenLine className="size-4" /> Who signs your documents
        </CardTitle>
        <CardDescription>Choose the head from the staff list. Their name, title and signature, and the school stamp, are printed on report cards and certificates. Only people who can change School Settings see them here.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="head-staff">Head of school</Label>
            <select id="head-staff" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={headId} onChange={(e) => setHeadId(e.target.value)}>
              <option value="">Choose from staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.role}
                </option>
              ))}
            </select>
            {chosen && <p className="text-xs text-muted-foreground">Printed as {chosen.name}.</p>}
            {!chosen && data.head_name && <p className="text-xs text-muted-foreground">Currently printed as {data.head_name}.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="head-title">Title</Label>
            <Input id="head-title" value={title} maxLength={60} list="head-titles" placeholder="Headmistress" onChange={(e) => setTitle(e.target.value)} />
            <datalist id="head-titles">
              {HEAD_TITLES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        </div>
        <div>
          <Button disabled={!changed || busy || !headId} onClick={() => run(() => save.saveDetails({ head_user_id: headId || null, head_title: title.trim() || null }), "Saved")}>
            Save head and title
          </Button>
        </div>
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <PictureField kind="signature" label="Signature" icon={PenLine} picture={data.signature} busy={busy} run={run} save={save} hint="Upload a picture, or let the head sign here. The drawing is saved as the signature." extra={
            <div className="space-y-2">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setSigning((v) => !v)}>
                {signing ? "Hide signing pad" : "Sign digitally"}
              </Button>
              {signing && (
                <SignaturePad
                  disabled={busy}
                  onSave={(image) =>
                    run(async () => {
                      await save.putPicture("signature", image);
                      setSigning(false);
                    }, "Signature saved")
                  }
                />
              )}
            </div>
          } />
          <PictureField kind="stamp" label="School stamp" icon={Stamp} picture={data.stamp} busy={busy} run={run} save={save} hint="Optional. A PNG with a clear background prints best." />
        </div>
      </CardContent>
    </Card>
  );
}

function PictureField({
  kind,
  label,
  icon: Icon,
  picture,
  hint,
  busy,
  run,
  save,
  extra,
}: {
  kind: BrandingPictureKind;
  label: string;
  icon: typeof Stamp;
  picture: ServerBranding["signature"];
  hint: string;
  busy: boolean;
  run: (work: () => Promise<unknown>, done: string) => void;
  save: ReturnType<typeof useServerBranding>;
  extra?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const choose = (file: File) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return toast.error("Use a PNG, JPG or WebP image");
    if (file.size > 8 * 1024 * 1024) return toast.error("That picture is too big");
    run(async () => save.putPicture(kind, await imageToDataUrl(file, 800)), kind === "signature" ? "Signature saved" : "Stamp saved");
  };
  return (
    <section className="space-y-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Icon className="size-4" /> {label}
      </p>
      <div className="flex h-24 items-center justify-center rounded-lg border border-dashed bg-white p-2">
        {picture?.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a short-lived address from the platform
          <img src={picture.url} alt={label} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-slate-500">{picture?.status === "checking" ? "Being checked…" : picture?.status === "refused" ? "This picture didn't pass its checks. Upload another." : "None yet"}</span>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => (e.target.files?.[0] && choose(e.target.files[0]), (e.target.value = ""))} />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <ImageUp /> {picture ? "Replace" : "Upload"}
        </Button>
        {picture && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(() => save.removePicture(kind), kind === "signature" ? "Signature removed" : "Stamp removed")}>
            <Trash2 /> Remove
          </Button>
        )}
      </div>
      {extra}
      <p className="text-xs text-muted-foreground">{hint}</p>
    </section>
  );
}
