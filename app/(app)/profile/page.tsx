"use client";

import { useRef, useState } from "react";
import { ImageUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/forms/password-input";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/common/page-header";
import { UserAvatar } from "@/components/common/user-avatar";
import { Field } from "@/components/forms/field";
import { NAME_KEYS, NameFields } from "@/components/forms/name-fields";
import { nameFields, namePartsOf, type NameParts } from "@/lib/names";
import { StudentAccountCards } from "@/components/student/link-vacation";
import { SignInNames } from "@/components/common/sign-in-names";
import { useStore } from "@/lib/store";
import { useCurrentUser, useTenant } from "@/lib/session";
import { DEMO_PASSWORD } from "@/lib/data/seed";
import { AVATAR_COLORS } from "@/lib/helpers";
import { API_MODE } from "@/lib/api/mode";
import { imageToDataUrl } from "@/lib/images";
import { rememberMe, removeMyPhoto, saveMyPhoto, saveMyProfile } from "@/lib/api/profile";
import { LinkButton } from "@/components/common/link-button";
import { errorText } from "@/lib/errors";

export default function ProfilePage() {
  const me = useCurrentUser();
  const { school } = useTenant();
  const passwords = useStore((s) => s.passwords);
  const client = useQueryClient();
  const photo = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<NameParts>(() => (me ? namePartsOf(me.user) : { firstName: "", middleName: "", lastName: "" }));
  const [phone, setPhone] = useState(me?.user.phone ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const u = me.user;

  const savePhoto = async (file: File) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return toast.error("Use a PNG, JPG or WebP image");
    const image = await imageToDataUrl(file, 800);
    if (API_MODE) {
      setBusy(true);
      try {
        rememberMe(client, await saveMyPhoto(image));
        toast.success("Photo saved");
      } catch (e) {
        toast.error(errorText(e, "That photo couldn't be saved"));
      } finally {
        setBusy(false);
      }
    } else {
      useStore.getState().update("users", u.id, { avatarUrl: image });
      toast.success("Photo saved");
    }
  };

  const saveDetails = async () => {
    if (API_MODE) {
      setBusy(true);
      try {
        rememberMe(client, await saveMyProfile({ first_name: name.firstName.trim(), middle_name: name.middleName?.trim() || null, last_name: name.lastName.trim(), phone: phone.trim() || null }));
        toast.success("Profile saved");
      } catch (e) {
        toast.error(errorText(e, "That couldn't be saved"));
      } finally {
        setBusy(false);
      }
    } else {
      useStore.getState().update("users", u.id, { ...nameFields(name), phone: phone.trim() });
      toast.success("Profile saved");
    }
  };

  return (
    <>
      <PageHeader title="Profile" description="Your photo, sign-in names, personal details and password." />
      <div className="grid grid-cols-1 max-w-4xl gap-4 lg:grid-cols-[280px_1fr]">
        <Card>
          <CardContent className="flex flex-col items-center text-center">
            <UserAvatar name={u.name} color={u.avatarColor} src={u.avatarUrl} size="xl" />
            <p className="mt-3 font-semibold">{u.name}</p>
            <p className="text-sm text-muted-foreground">{u.email}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1">
              {me.roles.map((r) => (
                <Badge key={r.id} variant="secondary">
                  {r.name}
                </Badge>
              ))}
            </div>
            {school && <p className="mt-2 text-xs text-muted-foreground">{school.name}</p>}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <input ref={photo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => (e.target.files?.[0] && savePhoto(e.target.files[0]), (e.target.value = ""))} />
              <Button variant="outline" size="sm" disabled={busy} onClick={() => photo.current?.click()}>
                <ImageUp /> {u.avatarUrl ? "Replace photo" : "Upload photo"}
              </Button>
              {u.avatarUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    if (API_MODE) {
                      setBusy(true);
                      try {
                        rememberMe(client, await removeMyPhoto());
                        toast.success("Photo removed");
                      } catch (e) {
                        toast.error(errorText(e, "That photo couldn't be removed"));
                      } finally {
                        setBusy(false);
                      }
                    } else {
                      useStore.getState().update("users", u.id, { avatarUrl: undefined });
                      toast.success("Photo removed");
                    }
                  }}
                >
                  <Trash2 /> Remove
                </Button>
              )}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  className="size-5 rounded-full ring-offset-2 ring-offset-card data-[on=true]:ring-2 data-[on=true]:ring-foreground"
                  data-on={u.avatarColor === c}
                  style={{ background: c }}
                  onClick={async () => {
                    if (API_MODE) {
                      try {
                        rememberMe(client, await saveMyProfile({ first_name: u.firstName ?? name.firstName, middle_name: u.middleName ?? null, last_name: u.lastName ?? name.lastName, avatar_color: c }));
                      } catch (e) {
                        toast.error(errorText(e, "That colour couldn't be saved"));
                      }
                    } else useStore.getState().update("users", u.id, { avatarColor: c });
                  }}
                  aria-label={`Avatar colour ${c}`}
                />
              ))}
            </div>
            <LinkButton href={`/profile/${u.id}`} variant="ghost" size="sm" className="mt-3">
              View profile page
            </LinkButton>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <SignInNames userId={u.id} title="Your sign-in names" person={API_MODE ? { username: u.username ?? "", email: u.email } : undefined} />
          {me.portal === "student" && <StudentAccountCards />}
          <Card>
            <CardHeader>
              <CardTitle>Personal details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <NameFields id="p-name" className="sm:col-span-2" bind={(part) => ({ value: name[NAME_KEYS[part]] ?? "", onChange: (e) => setName({ ...name, [NAME_KEYS[part]]: e.target.value }) })} />
              <Field label="Phone" htmlFor="p-phone">
                <Input id="p-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Email" hint="Contact your administrator to change your email." className="sm:col-span-2">
                <Input value={u.email ?? ""} placeholder="No email address" disabled />
              </Field>
            </CardContent>
            <CardFooter className="justify-end">
              <Button disabled={busy || !name.firstName.trim() || !name.lastName.trim()} onClick={saveDetails}>
                Save
              </Button>
            </CardFooter>
          </Card>
          {!API_MODE && (
            <Card>
              <CardHeader>
                <CardTitle>Change password</CardTitle>
                <CardDescription>Use at least 8 characters with a letter and a number.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <Field label="Current password" htmlFor="p-cur">
                  <PasswordInput id="p-cur" value={current} onChange={(e) => setCurrent(e.target.value)} />
                </Field>
                <Field label="New password" htmlFor="p-new">
                  <PasswordInput id="p-new" value={next} onChange={(e) => setNext(e.target.value)} />
                </Field>
                <Field label="Confirm" htmlFor="p-con" error={confirm && confirm !== next ? "Doesn't match" : undefined}>
                  <PasswordInput id="p-con" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                </Field>
              </CardContent>
              <CardFooter className="justify-end">
                <Button
                  disabled={!current || next.length < 8 || next !== confirm}
                  onClick={() => {
                    if (current !== (passwords[u.id] ?? DEMO_PASSWORD)) return toast.error("Current password is incorrect");
                    if (!/[0-9]/.test(next) || !/[A-Za-z]/.test(next)) return toast.error("Include a letter and a number");
                    useStore.getState().setPassword(u.id, next);
                    setCurrent("");
                    setNext("");
                    setConfirm("");
                    toast.success("Password changed");
                  }}
                >
                  Update password
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
