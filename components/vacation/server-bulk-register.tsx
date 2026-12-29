"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Download, FileSpreadsheet, Loader2, Printer, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { PageLoading } from "@/components/api/load-state";
import { EmptyState } from "@/components/common/empty-state";
import { LinkButton } from "@/components/common/link-button";
import { exportCsv } from "@/components/tables/export-button";
import { FileRows, MistakeTable, downloadMistakes, headingName, type Mistake } from "@/components/tables/mistakes";
import { RegistrationEnded } from "@/components/vacation/registration-ended";
import { registrationEnded } from "@/lib/vacation-registration";
import { useServerVacationCountry } from "@/components/vacation/server-country";
import { useCurrentUser, useScope } from "@/lib/session";
import { useApiWorkspace } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { useVacationCatalogue, type VacationCataloguePage } from "@/lib/api/vacation-public";
import { cancelVacationBulk, createVacationBulk, getVacationBulkOrder, payVacationBulk, previewVacationBulk, useVacationBulkOrder, type BulkPreview, type BulkRow, type VacationBulkOrderRow } from "@/lib/api/vacation-bulk";
import { PAYMENT_LABEL, fmtMoney, isMobileMoney, momoNumberOk } from "@/lib/vacation";
import { downloadBlob } from "@/lib/helpers";
import { errorText } from "@/lib/errors";
import { parseFile, placesOf, templateFile, type FilePlaces } from "@/lib/import-files";
import { capitals, importPhone } from "@/lib/import-text";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";
import type { Country, PaymentMethod } from "@/lib/types";
import { TestPhoneNote } from "@/components/vacation/test-phone-note";
import { countryById } from "@/lib/data/geography";
import { ReceiptActions } from "@/components/vacation/receipt";
import { usePrintOnly } from "@/components/print/print-only";
import { usePlatformInfo } from "@/lib/sources/platform";
import { examNumberOf } from "@/lib/exam-number";
import { groupReceipt } from "@/lib/vacation-receipt";
import { HEARD_FROM, heardFromLabel } from "@/lib/referrals";

const PUBLIC_COLUMNS = ["username", "first_name", "middle_name", "last_name", "gender", "date_of_birth", "email", "phone", "home_school_type", "home_school", "guardian_name", "guardian_phone", "year_group", "programme", "bundle", "subjects", "referral_code", "heard_from"];
const SCHOOL_COLUMNS = ["username", "year_group", "programme", "bundle", "subjects", "referral_code", "heard_from"];

/** A row as it is checked and kept: names and codes in capitals, phones as digits only. Usernames and emails stay as typed. */
const tidyRow = (r: BulkRow, countryId: string): BulkRow => ({
  ...capitals(r, ["first_name", "middle_name", "last_name", "gender", "home_school", "guardian_name", "subjects", "referral_code"]),
  ...Object.fromEntries(["phone", "guardian_phone"].filter((c) => c in r).map((c) => [c, importPhone(r[c], countryId)])),
});

/** A school's own list has fewer columns than the public one. */
const templateOf = (school: boolean) => (school ? "school_vacation_group" : "vacation_group");

/** Public "Register a group", or a school administrator registering that school's students (spec section 49.1.4.1). */
export function ServerBulkRegister({ school = false }: { school?: boolean }) {
  return (
    <Suspense>
      <BulkRegister school={school} />
    </Suspense>
  );
}

function BulkRegister({ school }: { school: boolean }) {
  const router = useRouter();
  const publicCountry = useServerVacationCountry();
  const { schoolId, school: tenant } = useScope();
  const workspace = useApiWorkspace(school ? schoolId : null);
  const countryCode = school ? workspace.data?.country.code ?? null : publicCountry.country?.code ?? null;
  const country = countryCode ? countryById(countryCode.toLowerCase()) : undefined;
  const catalogue = useVacationCatalogue(countryCode);
  const page = catalogue.data;
  const pending = school ? workspace.isPending || catalogue.isPending : publicCountry.pending || catalogue.isPending;
  const state = loadState(true, { isPending: pending, data: page, error: catalogue.error ?? workspace.error, refetch: catalogue.refetch });
  const me = useCurrentUser();
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<BulkRow[]>([]);
  /** The rows as they were typed, and where they are in the file. */
  const [file, setFile] = useState<{ typed: BulkRow[]; places: FilePlaces }>({ typed: [], places: { lines: [], columns: {} } });
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [payer, setPayer] = useState({ name: me?.user.name ?? "", phone: me?.user.phone ?? "", email: me?.user.email ?? "", organisation: "" });

  if (state.pending || state.error) return <div className={school ? "" : "p-8"}><PageLoading state={state} /></div>;
  if (!country || !page) return <EmptyState title="Registration isn't open right now" description="Check back before the next school vacation." className={school ? "" : "m-8"} />;
  if (school && tenant?.kind === "vacation") return <EmptyState title="This page is for a school's own students" description="Vacation Classes coordinators see groups on Registrations & Payments." />;
  if (registrationEnded(page)) return <RegistrationEnded page={page} className={school ? "" : "m-8"} />;

  const money = (minor: number) => fmtMoney(minor / 100, page.currency);
  // One mistake refuses the whole list: nothing is saved or paid for until it is corrected.
  const refused = !!preview && preview.problems.length > 0;
  const wrongRows = new Set(preview?.problems.map((p) => p.line)).size;
  // The server counts rows from 2 without the empty ones; the file may have some.
  const lineOf = (line: number) => file.places.lines[line - 2] ?? line;
  const mistakes: Mistake[] = (preview?.problems ?? []).map((p) => {
    // The year group's column was once called class.
    const key = p.column === "year_group" && !("year_group" in file.places.columns) ? "class" : (p.column ?? "");
    const row = lineOf(p.line);
    return { cell: file.places.columns[key] ? `${file.places.columns[key]}${row}` : "", row, column: key ? headingName(key) : "", typed: file.typed[p.line - 2]?.[key] ?? "", problem: p.reason };
  });
  const wrongCells = new Set((preview?.problems ?? []).map((p) => `${lineOf(p.line)}|${p.column === "year_group" && !("year_group" in file.places.columns) ? "class" : p.column}`));

  const loadFile = async (chosen: File) => {
    if (!/\.(csv|xlsx)$/i.test(chosen.name)) return toast.error("Upload an Excel file (.xlsx).");
    setBusy(true);
    try {
      const typed = await parseFile(chosen, templateOf(school));
      const parsed = typed.map((r) => tidyRow(r, page.country.code.toLowerCase()));
      if (parsed.length === 0) return toast.error("That file has no student rows.");
      if (parsed.length > 500) return toast.error("A group can have at most 500 students.");
      const next = await previewVacationBulk(page.country.code, parsed, school);
      setFileName(chosen.name);
      setFile({ typed, places: placesOf(typed) });
      setRows(parsed);
      setPreview(next);
    } catch (e) {
      toast.error(errorText(e, "The list couldn't be checked."));
    } finally {
      setBusy(false);
    }
  };

  const save = async (payNow: boolean) => {
    if (!preview || preview.problems.length > 0 || preview.student_count === 0) return;
    if (!payer.name.trim() || !payer.phone.trim()) return toast.error("Enter the payer's name and phone.");
    setBusy(true);
    try {
      const order = await createVacationBulk(school, {
        country: page.country.code,
        file_name: fileName || "group.xlsx",
        payer_name: payer.name.trim(),
        payer_phone: payer.phone.trim(),
        payer_email: payer.email.trim() || null,
        payer_organisation: payer.organisation.trim() || null,
        rows,
      });
      router.push(`/vacation/register-group/${order.id}${payNow ? "?pay=1" : ""}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The group couldn't be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={school ? "space-y-6" : "mx-auto max-w-5xl space-y-6 px-4 py-8"}>
      {!school && (
        <>
          <h1 className="text-2xl font-bold sm:text-3xl">Register a group — {page.session.name}</h1>
          <p className="text-muted-foreground">{`Vacation Classes in ${country.name}. Upload a list of up to 500 students and pay once for the whole group.`}</p>
        </>
      )}
      <Card>
        <CardHeader>
          <CardTitle>1. Download the template and choose your file</CardTitle>
          <CardDescription>
            {school ? "Each row is one of this school's students, by username, with the year group, their programme (SHS) and a bundle or subject codes." : "Each row is an existing student by username, or a new student with their details. No password is needed."} {page.price_by === "bundle" ? "This batch is priced by the number of subjects, so leave the bundle column empty and give the subject codes." : ""} The referral code and how they heard about us can be left empty. Only the template downloaded from this page can be uploaded. Keep its headings as they are. Phone numbers are digits only, with the country code. If any row has a mistake, the whole list is refused and the mistakes are listed.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void downloadTemplate(page, school)}>
            <Download /> Download template
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="animate-spin" /> : <UploadCloud />} Choose file
          </Button>
          <input ref={input} type="file" accept=".csv,.xlsx" className="hidden" onChange={(e) => (e.target.files?.[0] && void loadFile(e.target.files[0]), (e.target.value = ""))} />
          {fileName && <p className="self-center text-sm text-muted-foreground" data-no-translate>{fileName}</p>}
        </CardContent>
      </Card>

      {preview && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>2. Preview</CardTitle>
              <CardDescription>
                {refused ? "Nobody has been registered yet." : <>{preview.student_count} {preview.student_count === 1 ? "student" : "students"} · {money(preview.amount_minor)}</>}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!refused && (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">Student</th>
                        <th className="px-3 py-2 text-left font-medium">Class</th>
                        <th className="px-3 py-2 text-left font-medium">Selection</th>
                        <th className="px-3 py-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.ready.map((r) => (
                        <tr key={r.line} className="border-t">
                          <td className="px-3 py-2">
                            <p className="font-medium" data-no-translate>{r.name}</p>
                            <p className="text-xs text-muted-foreground">{r.username ? <span data-no-translate>{r.username}</span> : "New student"}</p>
                            {r.referral_code && <p className="text-xs text-muted-foreground">Referral code <span data-no-translate>{r.referral_code}</span></p>}
                            {r.heard_from && <p className="text-xs text-muted-foreground">Heard from <span>{r.heard_from_other || heardFromLabel(r.heard_from)}</span></p>}
                          </td>
                          <td className="px-3 py-2">{r.class_name}</td>
                          <td className="px-3 py-2">{r.bundle_name ?? r.subject_codes.join(", ")}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(r.amount_minor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {refused && (
                <div className="space-y-3">
                  <Alert variant="destructive">
                    <AlertTriangle />
                    <AlertTitle>{wrongRows === 1 ? "Upload refused: 1 row has a mistake" : `Upload refused: ${wrongRows} rows have mistakes`}</AlertTitle>
                    <AlertDescription>Correct the rows below in your file, then upload it again.</AlertDescription>
                  </Alert>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
                      <UploadCloud /> Upload the corrected file
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => downloadMistakes(mistakes)}>
                      <FileSpreadsheet /> Download the mistakes
                    </Button>
                  </div>
                  <MistakeTable mistakes={mistakes} />
                  <FileRows rows={file.typed} lines={file.places.lines} wrong={wrongCells} />
                </div>
              )}
            </CardContent>
          </Card>

          {!refused && (
            <Card>
              <CardHeader>
                <CardTitle>3. Payer details</CardTitle>
                <CardDescription>One payment covers the whole group. You can pay now or later from the receipt page.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <Field label="Payer name" required>
                  <Input value={payer.name} onChange={(e) => setPayer({ ...payer, name: e.target.value })} />
                </Field>
                <Field label="Payer phone" required>
                  <Input type="tel" value={payer.phone} onChange={(e) => setPayer({ ...payer, phone: e.target.value })} />
                </Field>
                <Field label="Payer email">
                  <Input type="email" value={payer.email} onChange={(e) => setPayer({ ...payer, email: e.target.value })} />
                </Field>
                <Field label="Organisation">
                  <Input value={payer.organisation} onChange={(e) => setPayer({ ...payer, organisation: e.target.value })} />
                </Field>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <Button disabled={busy || preview.student_count === 0} onClick={() => void save(true)}>
                    Continue to payment
                  </Button>
                  <Button variant="outline" disabled={busy || preview.student_count === 0} onClick={() => void save(false)}>
                    Save and pay later
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
      {!school && (
        <p className="text-sm text-muted-foreground">
          Registering one student? <LinkButton href="/vacation/register" variant="link" className="h-auto p-0">Register now</LinkButton>
        </p>
      )}
    </div>
  );
}

export function ServerBulkReceipt({ id, startPay = false }: { id: string; startPay?: boolean }) {
  const query = useVacationBulkOrder(id);
  const catalogue = useVacationCatalogue(query.data?.country ?? null);
  const country = query.data ? countryById(query.data.country.toLowerCase()) : undefined;
  const page = catalogue.data;
  const state = loadState(true, { isPending: query.isPending || (!!query.data && catalogue.isPending), data: query.data, error: query.error ?? catalogue.error, refetch: query.refetch });
  if (state.pending || state.error) return <div className="p-8"><PageLoading state={state} /></div>;
  if (!query.data) return <EmptyState title="This group couldn't be found" className="m-8" />;
  return <Receipt order={query.data} page={page ?? null} country={country} startPay={startPay} onChange={() => void query.refetch()} />;
}

function Receipt({ order, page, country, startPay, onChange }: { order: VacationBulkOrderRow; page: VacationCataloguePage | null; country: Country | undefined; startPay: boolean; onChange: () => void }) {
  const money = (minor: number) => fmtMoney(minor / 100, order.currency);
  const platform = usePlatformInfo();
  const receipt = groupReceipt(order, money, { name: platform.name, supportEmail: platform.supportEmail });
  const [slipsPortal, printOnly] = usePrintOnly();
  const [paying, setPaying] = useState(startPay && order.status === "awaiting_payment");
  const methods = page?.payment_methods ?? [];
  const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? "card");
  const [typed, setPhone] = useState(order.payer_phone);
  // With Paystack test keys only Paystack's test number works, so it is filled in and locked (spec section 49.1.4).
  const testPhone = page?.test_phone ?? null;
  const phone = testPhone ?? typed;
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const momo = isMobileMoney(method);
  const hostedCard = page?.card_checkout === "hosted";

  const pay = async () => {
    if (!country) return;
    if (momo && !momoNumberOk(country, phone)) return setErr(`Enter your ${PAYMENT_LABEL[method]} number`);
    if (!momo && !hostedCard && (card.number.replace(/\s/g, "").length < 15 || !/^\d{2}\/\d{2}$/.test(card.expiry) || card.cvc.length < 3)) return setErr("Check your card details");
    setErr(null);
    setBusy(true);
    try {
      let paid = await payVacationBulk(order.id, { method: method as Exclude<PaymentMethod, "cash">, phone: momo ? phone : undefined, card_last4: momo || hostedCard ? undefined : card.number.replace(/\s/g, "").slice(-4) });
      if (paid.checkout_url) {
        window.location.assign(paid.checkout_url);
        return;
      }
      if (paid.payment_status && paid.payment_status !== "succeeded") {
        for (let i = 0; i < 40 && paid.status !== "paid"; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          paid = await getVacationBulkOrder(order.id);
        }
        if (paid.status !== "paid") {
          setErr(paid.payment_display || "Payment is waiting to be confirmed. Keep this page open, or come back after you approve it on your phone.");
          return;
        }
      }
      setPaying(false);
      onChange();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "The payment couldn't be taken.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold">Group receipt</h1>
      <p className="text-muted-foreground">
        {order.student_count} {order.student_count === 1 ? "student" : "students"} · {money(order.amount_minor)} · {order.status === "paid" ? "Paid" : order.status === "cancelled" ? "Cancelled" : "Awaiting payment"}
      </p>
      <Card>
        <CardHeader>
          <CardTitle data-no-translate>{order.payer_name}</CardTitle>
          <CardDescription>
            {order.payer_organisation ? `${order.payer_organisation} · ` : ""}
            {order.file_name}
            {order.payment ? ` · ${order.payment.reference}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Student</th>
                  <th className="px-3 py-2 text-left font-medium">Class</th>
                  <th className="px-3 py-2 text-left font-medium">Selection</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {order.students.map((s) => (
                  <tr key={s.id} className="border-t">
                    <td className="px-3 py-2">
                      <p className="font-medium" data-no-translate>{s.name}</p>
                      <p className="text-xs text-muted-foreground" data-no-translate>{s.username}</p>
                    </td>
                    <td className="px-3 py-2">{s.class_name ?? "—"}</td>
                    <td className="px-3 py-2">{s.bundle_name ?? s.subject_names.join(", ")}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(s.amount_minor)}</td>
                    <td className="px-3 py-2">{s.status === "paid" ? "Paid" : s.status === "cancelled" ? "Cancelled" : "Awaiting payment"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <ReceiptActions data={receipt} />
            <Button variant="outline" onClick={() => exportCsv("vacation-group-receipt", ["Student", "Username", "Year group", "Programme", "Selection", "Amount", "Status"], order.students.map((s) => [s.name, s.username, s.class_name, s.programme_name ?? "", s.bundle_name ?? s.subject_names.join(", "), s.amount_minor / 100, s.status]))}>
              <Download /> Spreadsheet
            </Button>
            {order.status === "paid" && order.slips.length > 0 && (
              <>
                <Button variant="outline" onClick={() => printOnly(<SlipSheet order={order} />)}>
                  <Printer /> Print sign-in slips
                </Button>
                <Button variant="outline" onClick={() => exportCsv("vacation-group-slips", ["Name", "Username", "Code", "Year group"], order.slips.map((s) => [s.name, s.username, s.code, s.class]))}>
                  <FileSpreadsheet /> Slips spreadsheet
                </Button>
              </>
            )}
            {order.status === "awaiting_payment" && (
              <>
                <Button onClick={() => setPaying(true)}>Pay {money(order.amount_minor)}</Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await cancelVacationBulk(order.id);
                      toast.success("Group cancelled");
                      onChange();
                    } catch (e) {
                      toast.error(e instanceof ApiError ? e.message : "The group couldn't be cancelled.");
                    }
                  }}
                >
                  Cancel group
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {order.status === "paid" && order.slips.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Sign-in slips</CardTitle>
            <CardDescription>Each new student uses this username and one-time code to choose a password.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {order.slips.map((s) => (
              <SlipCard key={s.username} slip={s} />
            ))}
          </CardContent>
        </Card>
      )}
      {slipsPortal}

      {paying && page && country && (
        <Card>
          <CardHeader>
            <CardTitle>Pay {money(order.amount_minor)}</CardTitle>
            <CardDescription>One payment for the whole group.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {methods.map((m) => (
                <button key={m} onClick={() => setMethod(m)} className={cn("flex items-center gap-3 rounded-lg border p-3 text-left text-sm", method === m && "border-primary bg-primary/5 ring-2 ring-primary/30")}>
                  {PAYMENT_LABEL[m]}
                </button>
              ))}
            </div>
            {momo ? (
              <Field label={`${PAYMENT_LABEL[method]} number`}>
                <Input type="tel" value={phone} readOnly={!!testPhone} onChange={(e) => setPhone(e.target.value)} data-no-translate />
                {testPhone && <TestPhoneNote method={method} />}
              </Field>
            ) : hostedCard ? (
              <p className="text-sm text-muted-foreground">You will continue to the payment partner&apos;s card page. Card numbers are not typed here.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_100px_80px]">
                <Field label="Card number">
                  <Input inputMode="numeric" maxLength={19} value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} />
                </Field>
                <Field label="Expiry">
                  <Input value={card.expiry} maxLength={5} onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 4); setCard({ ...card, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }); }} />
                </Field>
                <Field label="CVC">
                  <Input inputMode="numeric" maxLength={4} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} />
                </Field>
              </div>
            )}
            {err && <p className="text-sm text-destructive">{err}</p>}
            <Button size="lg" className="h-11 w-full" disabled={busy} onClick={() => void pay()}>
              {busy ? <Loader2 className="animate-spin" /> : null} Pay {money(order.amount_minor)}
            </Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}

async function downloadTemplate(page: VacationCataloguePage, school: boolean) {
  const codes = [
    ["Kind", "Name or code"],
    ...page.classes.map((c) => ["Year group", c.name]),
    ...(page.classes.some((c) => c.asks_programme) ? (page.programmes ?? []).map((p) => ["Programme", p.name]) : []),
    ...page.bundles.filter((b) => b.active).map((b) => ["Bundle", b.name]),
    ...page.subjects.map((s) => ["Subject", s.code]),
    ...Object.values(HEARD_FROM).map((label) => ["Heard from", label]),
  ];
  // In Ghana the admission year finishes a senior high student's index number (spec section 22.1).
  const exam = examNumberOf(page.country.code.toLowerCase());
  const blob = await templateFile(templateOf(school), school ? SCHOOL_COLUMNS : [...PUBLIC_COLUMNS, ...(exam.digits ? ["admission_year"] : []), exam.column], [], [{ sheet: "Codes", rows: codes }]);
  downloadBlob(blob, school ? "vacation-school-group.xlsx" : "vacation-group.xlsx");
}

type Slip = VacationBulkOrderRow["slips"][number];

function SlipCard({ slip }: { slip: Slip }) {
  return (
    <div className="rounded-lg border p-3 text-sm break-inside-avoid">
      <p className="font-medium" data-no-translate>{slip.name}</p>
      <p data-no-translate>{slip.username}</p>
      <p className="text-lg font-bold tracking-widest" data-no-translate>{slip.code}</p>
      <p className="text-muted-foreground">{slip.class}</p>
    </div>
  );
}

/** The group's sign-in slips on their own, two to a row, for cutting out. */
function SlipSheet({ order }: { order: VacationBulkOrderRow }) {
  return (
    <div className="space-y-3 text-slate-900">
      <p className="text-sm font-semibold" data-no-translate>{order.payer_name}</p>
      <p className="text-xs">Each new student uses this username and one-time code to choose a password.</p>
      <div className="grid grid-cols-2 gap-3">
        {order.slips.map((s) => (
          <SlipCard key={s.username} slip={s} />
        ))}
      </div>
    </div>
  );
}
