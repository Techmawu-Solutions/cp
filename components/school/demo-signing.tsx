"use client";

import { useRef, useState } from "react";
import { ImageUp, PenLine, Stamp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SignaturePad } from "@/components/common/signature-pad";
import { imageToDataUrl } from "@/lib/images";
import { useStore } from "@/lib/store";
import type { School } from "@/lib/types";
import { HEAD_TITLES, VACATION_SIGNER_TITLES } from "@/lib/school-meta";

/** Demo School Settings: choose the head from staff and sign or upload a signature. */
export function DemoSigningSettings({ school }: { school: School }) {
  const users = useStore((s) => s.users);
  const roles = useStore((s) => s.roles);
  const staff = users.filter((u) => {
    if (u.schoolId !== school.id || u.status !== "active") return false;
    const role = roles.find((r) => r.id === u.roleId);
    return role && role.key !== "student" && role.key !== "guardian";
  });
  const vacation = school.kind === "vacation";
  const [headId, setHeadId] = useState(school.headUserId ?? "");
  // Vacation Classes have no head of school: the signer's name is typed (spec section 49.1.1).
  const [name, setName] = useState(school.headName ?? "");
  const [title, setTitle] = useState(school.headTitle ?? "");
  const [signing, setSigning] = useState(false);
  const saveHead = () => {
    if (vacation) {
      if (!name.trim()) return toast.error("Type the name to print");
      useStore.getState().update("schools", school.id, { headUserId: undefined, headName: name.trim(), headTitle: title.trim() || undefined });
      return toast.success("Saved");
    }
    const person = staff.find((s) => s.id === headId);
    if (!person) return toast.error("Choose the head from the staff list");
    useStore.getState().update("schools", school.id, { headUserId: person.id, headName: person.name, headTitle: title.trim() || undefined });
    toast.success("Saved");
  };
  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenLine className="size-4" /> Who signs your documents
        </CardTitle>
        <CardDescription>
          {vacation
            ? "Type the name and title to print on Vacation Classes report cards and certificates, with the signature and logo below. They don't have to be someone with an account here."
            : "Choose the head from the staff list. Their name, title and signature, and the school stamp, are printed on report cards and certificates."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {vacation ? (
            <div className="space-y-1.5">
              <Label htmlFor="demo-signer">Signed by</Label>
              <Input id="demo-signer" value={name} maxLength={120} placeholder="Full name" onChange={(e) => setName(e.target.value)} data-no-translate />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="demo-head">Head of school</Label>
              <select id="demo-head" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={headId} onChange={(e) => setHeadId(e.target.value)}>
                <option value="">Choose from staff</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="demo-title">Title</Label>
            <Input id="demo-title" value={title} maxLength={60} list="demo-head-titles" placeholder={vacation ? "Vacation Classes Coordinator" : "Headmistress"} onChange={(e) => setTitle(e.target.value)} />
            <datalist id="demo-head-titles">
              {(vacation ? VACATION_SIGNER_TITLES : HEAD_TITLES).map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        </div>
        <Button onClick={saveHead}>{vacation ? "Save name and title" : "Save head and title"}</Button>
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          <DemoPicture school={school} field="signatureUrl" label="Signature" icon={PenLine} extra={
            <div className="space-y-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setSigning((v) => !v)}>
                {signing ? "Hide signing pad" : "Sign digitally"}
              </Button>
              {signing && (
                <SignaturePad
                  onSave={(image) => {
                    useStore.getState().update("schools", school.id, { signatureUrl: image });
                    setSigning(false);
                    toast.success("Signature saved");
                  }}
                />
              )}
            </div>
          } />
          {/* Vacation Classes have no school stamp: their logo is printed in its place (spec section 49.1.1). */}
          <DemoPicture school={school} field="stampUrl" label={vacation ? "Vacation Classes logo" : "School stamp"} icon={vacation ? ImageUp : Stamp} />
        </div>
      </CardContent>
    </Card>
  );
}

function DemoPicture({ school, field, label, icon: Icon, extra }: { school: School; field: "signatureUrl" | "stampUrl"; label: string; icon: typeof Stamp; extra?: React.ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const src = school[field];
  return (
    <section className="space-y-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Icon className="size-4" /> {label}
      </p>
      <div className="flex h-24 items-center justify-center rounded-lg border border-dashed bg-white p-2">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- demo data URL
          <img src={src} alt={label} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-xs text-slate-500">None yet</span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          useStore.getState().update("schools", school.id, { [field]: await imageToDataUrl(file, 800) });
          toast.success(field === "signatureUrl" ? "Signature saved" : "Stamp saved");
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
          <ImageUp /> {src ? "Replace" : "Upload"}
        </Button>
        {src && (
          <Button variant="ghost" size="sm" onClick={() => (useStore.getState().update("schools", school.id, { [field]: undefined }), toast.success(field === "signatureUrl" ? "Signature removed" : "Stamp removed"))}>
            <Trash2 /> Remove
          </Button>
        )}
      </div>
      {extra}
    </section>
  );
}
