"use client";

import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { InlineLoading } from "@/components/common/loading";
import { SubjectCost } from "@/components/vacation/bundle-size-step";
import { PayForm, payNote } from "@/components/vacation/pay-form";
import { addedTotal } from "@/lib/vacation-rules";
import { addVacationSubjects, getAddableSubjects, getVacationRegistration, type VacationAddable, type VacationRegistrationRow } from "@/lib/api/vacation-public";
import { countryById } from "@/lib/data/geography";
import { errorText } from "@/lib/errors";
import { fmtDate } from "@/lib/helpers";
import { PAYMENT_LABEL, addSubjects, addableSubjects, fmtMoney, moneyOf, paymentMethodsFor, vacationSchoolOfSession } from "@/lib/vacation";
import { countryIdOf } from "@/lib/data/geography";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { PaymentMethod, VacationRegistration } from "@/lib/types";

/**
 * Subjects added to a registration that is already paid (spec section
 * 49.1.4.8): each at its full fee, because the recordings of classes already
 * held come with it. In a batch that prices by the number of subjects, places
 * left in the bundle are filled first.
 */

type Choice = { id: string; name: string; color?: string | null; fee: number; free?: boolean; surcharge?: number };
/** Set in a batch that prices by the number of subjects: places already paid for, and what each subject after them costs. */
type Places = { placesLeft: number; extra: number } | null;

/** The subjects to tick, their total, and what comes under it: a payment form, or a button. */
function SubjectsToAdd({ subjects, bundle, money, recordings, until, finish }: { subjects: Choice[]; bundle: Places; money: (fee: number) => string; recordings: boolean; /** The student's last day to add; the coordinator has until the batch closes. */ until?: string; finish: (ids: string[], total: number) => ReactNode }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState<Choice | null>(null);
  const chosen = subjects.filter((s) => picked.has(s.id));
  const ids = chosen.map((s) => s.id);
  const total = bundle ? addedTotal(bundle, chosen) : chosen.reduce((sum, s) => sum + s.fee, 0);
  if (subjects.length === 0) return <p className="text-sm text-muted-foreground">There are no more subjects to add for this year group.</p>;
  const tick = (id: string, on: boolean) =>
    setPicked((p) => {
      const n = new Set(p);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{payText(bundle, money)}</p>
      {recordings && (
        <Alert>
          <AlertDescription>The recordings of classes already held are included.</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-2">
        {subjects.map((s) => (
          <label key={s.id} className={cn("flex cursor-pointer items-center gap-3 rounded-lg border p-3", picked.has(s.id) && "border-primary bg-primary/5")}>
            <Checkbox checked={picked.has(s.id)} onCheckedChange={(c) => (c && bundle && (s.surcharge ?? 0) > 0 ? setAsking(s) : tick(s.id, !!c))} />
            <span className="size-2.5 rounded-full" style={{ background: s.color ?? undefined }} />
            <span className="flex-1 text-sm font-medium">{s.name}</span>
            {bundle ? <SubjectCost free={!!s.free} surcharge={s.surcharge ?? 0} money={money} /> : <span className="text-sm tabular-nums">{money(s.fee)}</span>}
          </label>
        ))}
      </div>
      {until && <p className="text-xs text-muted-foreground">{`You can add subjects until ${fmtDate(until)}.`}</p>}
      <p className="flex justify-between border-t pt-3 text-lg font-bold">
        <span>Total</span>
        <span>{money(total)}</span>
      </p>
      {ids.length > 0 && finish(ids, total)}
      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking ? `${asking.name} costs more` : ""}
        description={asking ? `It costs ${money(asking.surcharge ?? 0)} more than the other subjects.` : undefined}
        confirmLabel="Add this subject"
        onConfirm={() => asking && tick(asking.id, true)}
      />
    </div>
  );
}

function payText(bundle: Places, money: (fee: number) => string) {
  if (!bundle) return "Each subject costs its full fee.";
  const after = `Each subject costs ${money(bundle.extra)}, and free subjects cost nothing.`;
  if (bundle.placesLeft === 0) return after;
  return bundle.placesLeft === 1 ? `There is room for 1 more subject in the bundle, already paid for. After that, each costs ${money(bundle.extra)}.` : `There is room for ${bundle.placesLeft} more subjects in the bundle, already paid for. After that, each costs ${money(bundle.extra)}.`;
}

function AddButton({ label = "Add subjects", onAdd }: { label?: string; onAdd: () => Promise<string | null> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Button
        className="w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(await onAdd());
          setBusy(false);
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Plus />} {label}
      </Button>
    </div>
  );
}

function AddDialog({ open, onClose, name, children }: { open: boolean; onClose: () => void; /** Whose registration, on the coordinator's page. */ name?: string; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add subjects</DialogTitle>
          {name ? <DialogDescription data-no-translate>{name}</DialogDescription> : <DialogDescription>The subjects you have stay as they are.</DialogDescription>}
        </DialogHeader>
        {open && children}
      </DialogContent>
    </Dialog>
  );
}

const choices = (offer: VacationAddable): Choice[] => offer.subjects.map((s) => ({ id: s.id, name: s.name, color: s.color, fee: s.fee_minor, free: s.free, surcharge: s.surcharge_minor }));
const placesOf = (offer: VacationAddable): Places => (offer.bundle ? { placesLeft: offer.bundle.places_left, extra: offer.bundle.extra_minor } : null);
const NOT_APPROVED = "The payment wasn't approved. Check the number and try again, or choose another way to pay.";
const ADD_FAILED = "The subjects couldn't be added. Try again in a moment.";

/** The student's own dialog, on the server. */
export function AddSubjectsDialog({ reg, onClose }: { reg: VacationRegistrationRow | null; onClose: () => void }) {
  return (
    <AddDialog open={!!reg} onClose={onClose}>
      {reg && <StudentAdds reg={reg} onClose={onClose} />}
    </AddDialog>
  );
}

function StudentAdds({ reg, onClose }: { reg: VacationRegistrationRow; onClose: () => void }) {
  const client = useQueryClient();
  const offer = useQuery({ queryKey: ["vacation-addable", reg.id], queryFn: () => getAddableSubjects(reg.id), staleTime: 0, gcTime: 0 });
  if (offer.isPending) return <InlineLoading />;
  if (offer.error) return <p className="text-sm text-destructive">{errorText(offer.error, ADD_FAILED)}</p>;
  if (!offer.data.open) return <p className="text-sm text-muted-foreground">{offer.data.reason}</p>;
  const { payment } = offer.data;
  const money = (minor: number) => fmtMoney(minor / 100, reg.currency);

  const add = async (ids: string[], input: { method?: Exclude<PaymentMethod, "cash">; phone?: string; card_last4?: string }): Promise<string | null> => {
    try {
      const started = await addVacationSubjects(reg.id, { subject_ids: ids, ...input });
      if (started.checkout_url) {
        window.location.assign(started.checkout_url);
        // The page is on its way to the card form: keep the button busy.
        return await new Promise<null>(() => {});
      }
      const id = started.additions?.at(-1)?.id;
      const mine = (r: VacationRegistrationRow) => r.additions?.find((a) => a.id === id);
      let now = mine(started);
      for (let i = 0; i < 40 && now?.status === "awaiting_payment" && now.latest_payment?.status !== "failed"; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        now = mine(await getVacationRegistration(reg.id));
      }
      void client.invalidateQueries({ queryKey: ["vacation-mine"] });
      if (now?.status !== "paid") return now?.latest_payment?.status === "failed" ? NOT_APPROVED : started.payment_display || "Payment is waiting to be confirmed. It shows on this page once you approve it on your phone.";
      toast.success("Subjects added");
      onClose();
      return null;
    } catch (e) {
      return errorText(e, ADD_FAILED);
    }
  };
  return (
    <SubjectsToAdd
      subjects={choices(offer.data)}
      bundle={placesOf(offer.data)}
      money={money}
      recordings={offer.data.recordings}
      until={offer.data.until}
      finish={(ids, total) =>
        total === 0 ? (
          <AddButton onAdd={() => add(ids, {})} />
        ) : (
          <PayForm country={countryById(payment.country.toLowerCase())!} methods={payment.methods as PaymentMethod[]} testPhone={payment.test_phone} hostedCard={payment.card_checkout === "hosted"} amount={money(total)} note={payNote(payment.driver)} onPay={(input) => add(ids, input)} />
        )
      }
    />
  );
}

/** The coordinator's dialog: the student paid in cash. */
export function AddSubjectsForStudent({ reg, load, onAdd, onClose }: { reg: VacationRegistrationRow | null; load: (id: string) => Promise<VacationAddable>; onAdd: (input: { id: string; subjectIds: string[] }) => Promise<unknown>; onClose: () => void }) {
  return (
    <AddDialog open={!!reg} onClose={onClose} name={reg?.name}>
      {reg && <CoordinatorAdds reg={reg} load={load} onAdd={onAdd} onClose={onClose} />}
    </AddDialog>
  );
}

function CoordinatorAdds({ reg, load, onAdd, onClose }: { reg: VacationRegistrationRow; load: (id: string) => Promise<VacationAddable>; onAdd: (input: { id: string; subjectIds: string[] }) => Promise<unknown>; onClose: () => void }) {
  const offer = useQuery({ queryKey: ["vacation-addable-by-staff", reg.id], queryFn: () => load(reg.id), staleTime: 0, gcTime: 0 });
  if (offer.isPending) return <InlineLoading />;
  if (offer.error) return <p className="text-sm text-destructive">{errorText(offer.error, ADD_FAILED)}</p>;
  if (!offer.data.open) return <p className="text-sm text-muted-foreground">{offer.data.reason}</p>;
  const money = (minor: number) => fmtMoney(minor / 100, reg.currency);
  return (
    <SubjectsToAdd
      subjects={choices(offer.data)}
      bundle={placesOf(offer.data)}
      money={money}
      recordings={offer.data.recordings}
      finish={(ids, total) => (
        <AddButton
          label={total === 0 ? "Add subjects" : `Record ${money(total)} cash and add`}
          onAdd={async () => {
            try {
              await onAdd({ id: reg.id, subjectIds: ids });
              toast.success("Subjects added");
              onClose();
              return null;
            } catch (e) {
              return errorText(e, ADD_FAILED);
            }
          }}
        />
      )}
    />
  );
}

/** Both dialogs in demo mode: the student pays (simulated), the coordinator records cash. */
export function DemoAddSubjects({ reg, cash = false, name, onClose }: { reg: VacationRegistration | null; cash?: boolean; name?: string; onClose: () => void }) {
  return (
    <AddDialog open={!!reg} onClose={onClose} name={name}>
      {reg && <DemoAdds reg={reg} cash={cash} onClose={onClose} />}
    </AddDialog>
  );
}

function DemoAdds({ reg, cash, onClose }: { reg: VacationRegistration; cash: boolean; onClose: () => void }) {
  const db = useStore();
  const school = vacationSchoolOfSession(db, reg.sessionId);
  const country = countryById(school ? countryIdOf(school) : "gh")!;
  const money = moneyOf(school);
  const offer = addableSubjects(db, reg, cash);
  if (offer.reason) return <p className="text-sm text-muted-foreground">{offer.reason}</p>;
  const add = (ids: string[], payment?: { method: PaymentMethod; phone?: string; last4?: string }) => {
    try {
      addSubjects(reg.id, ids, payment, cash);
      toast.success("Subjects added");
      onClose();
      return null;
    } catch (e) {
      return errorText(e, ADD_FAILED);
    }
  };
  return (
    <SubjectsToAdd
      subjects={offer.subjects}
      bundle={offer.bundle}
      money={money}
      recordings={offer.recordings}
      until={cash ? undefined : offer.until}
      finish={(ids, total) =>
        total === 0 || cash ? (
          <AddButton label={total === 0 ? "Add subjects" : `Record ${money(total)} cash and add`} onAdd={async () => add(ids, total === 0 ? undefined : { method: "cash" })} />
        ) : (
          <PayForm
            country={country}
            methods={paymentMethodsFor(country.id)}
            amount={money(total)}
            note="Prototype: no real payment is taken."
            onPay={async (input) => {
              await new Promise((r) => setTimeout(r, 1600));
              return add(ids, { method: input.method, phone: input.phone, last4: input.card_last4 });
            }}
          />
        )
      }
    />
  );
}

/** Each lot of added subjects under a registration: what, how much, and where its payment stands. */
export function AddedSubjects({ rows }: { rows: { id: string; names: string[]; amount: string; status: string; at: string; method?: string | null; reference?: string | null; failed?: boolean }[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="font-medium">Added subjects</p>
      {rows.map((a) => (
        <div key={a.id} className="flex flex-wrap justify-between gap-x-4 rounded-lg border px-3 py-2">
          <span>{a.names.join(", ")}</span>
          <span className="tabular-nums">{a.amount}</span>
          <span className={cn("w-full text-xs text-muted-foreground", a.failed && "text-destructive")}>
            {a.status === "awaiting_payment" ? (a.failed ? "The payment wasn't approved. Add the subjects again to pay." : "Waiting for payment") : [a.status === "refunded" ? "Refunded" : null, fmtDate(a.at), a.method ? PAYMENT_LABEL[a.method as PaymentMethod] : null, a.reference].filter(Boolean).join(" · ")}
          </span>
        </div>
      ))}
    </div>
  );
}
