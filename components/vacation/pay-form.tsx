"use client";

import { useState } from "react";
import { CreditCard, Loader2, Smartphone } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { TestPhoneNote } from "@/components/vacation/test-phone-note";
import { PAYMENT_LABEL, isMobileMoney, momoNumberOk } from "@/lib/vacation";
import { cn } from "@/lib/utils";
import type { Country, PaymentMethod } from "@/lib/types";

const MOMO_EXAMPLE: Record<string, string> = { gh: "024 123 4567", mz: "84 123 4567" };
const MOMO_COLOUR: Partial<Record<PaymentMethod, string>> = { momo_mtn: "text-yellow-500", momo_telecel: "text-red-500", momo_airteltigo: "text-blue-500", mpesa: "text-red-600", emola: "text-orange-500", mkesh: "text-sky-600" };

export type PayInput = { method: Exclude<PaymentMethod, "cash">; phone?: string; card_last4?: string };

/** What the form says under the button, by who takes the payment. */
export const payNote = (driver?: string) =>
  driver === "paystack"
    ? "Payment is taken by Paystack. Approve Mobile Money on your phone, or continue to the card page."
    : driver === "saopay"
      ? "Payment is taken by Sao Pay. Approve Mobile Money on your phone, or continue to the card page."
      : "On this server, a test payment is confirmed at once. No real money is taken until a payment partner is connected.";

/** Mobile money or a card, for a registration or for subjects added to one (spec sections 49.1.4 and 49.1.4.8). */
export function PayForm({
  country,
  methods,
  testPhone = null,
  hostedCard = false,
  amount,
  note,
  disabled = false,
  onPay,
}: {
  country: Country;
  methods: PaymentMethod[];
  /** With Paystack test keys only Paystack's test number works, so it is filled in and locked (spec section 49.1.4). */
  testPhone?: string | null;
  hostedCard?: boolean;
  /** Already formatted. */
  amount: string;
  note: string;
  disabled?: boolean;
  /** Answers with a problem to show, or null once it is done. */
  onPay: (input: PayInput) => Promise<string | null>;
}) {
  const [method, setMethod] = useState<PaymentMethod>(methods[0]!);
  const [typed, setPhone] = useState("");
  const phone = testPhone ?? typed;
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const momo = isMobileMoney(method);
  const example = MOMO_EXAMPLE[country.id] ?? `${country.dialCode} …`;

  const pay = async () => {
    if (momo && !momoNumberOk(country, phone)) return setErr(`Enter your ${PAYMENT_LABEL[method]} number, e.g. ${example}`);
    if (!momo && !hostedCard && (card.number.replace(/\s/g, "").length < 15 || !/^\d{2}\/\d{2}$/.test(card.expiry) || card.cvc.length < 3)) return setErr("Check your card details");
    setErr(null);
    setBusy(true);
    try {
      setErr(await onPay({ method: method as PayInput["method"], phone: momo ? phone : undefined, card_last4: momo || hostedCard ? undefined : card.number.replace(/\s/g, "").slice(-4) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {methods.map((m) => (
          <button key={m} type="button" disabled={busy} onClick={() => setMethod(m)} className={cn("flex items-center gap-3 rounded-lg border p-3 text-left text-sm", method === m && "border-primary bg-primary/5 ring-2 ring-primary/30")}>
            {m === "card" ? <CreditCard className="size-5" /> : <Smartphone className={cn("size-5", MOMO_COLOUR[m])} />}
            {PAYMENT_LABEL[m]}
          </button>
        ))}
      </div>
      {momo ? (
        <Field label={`${PAYMENT_LABEL[method]} number`} htmlFor="pay-phone">
          <Input id="pay-phone" type="tel" value={phone} readOnly={!!testPhone} onChange={(e) => setPhone(e.target.value)} placeholder={example} data-no-translate />
          {testPhone && <TestPhoneNote method={method} />}
        </Field>
      ) : hostedCard ? (
        <p className="text-sm text-muted-foreground">You will continue to the payment partner&apos;s card page. Card numbers are not typed here.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_100px_80px]">
          <Field label="Card number">
            <Input inputMode="numeric" maxLength={19} value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} placeholder="4111111111111111" />
          </Field>
          <Field label="Expiry">
            <Input value={card.expiry} maxLength={5} onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 4); setCard({ ...card, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }); }} placeholder="MM/YY" />
          </Field>
          <Field label="CVC">
            <Input inputMode="numeric" maxLength={4} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} placeholder="123" />
          </Field>
        </div>
      )}
      {err && <p className="text-sm text-destructive">{err}</p>}
      {busy && momo && (
        <Alert>
          <Loader2 className="animate-spin" />
          <AlertDescription>A payment prompt was sent to {phone}. Approve it with your PIN…</AlertDescription>
        </Alert>
      )}
      <Button size="lg" className="h-11 w-full bg-primary text-base text-primary-foreground hover:bg-primary/90" disabled={busy || disabled} onClick={() => void pay()}>
        {busy ? <Loader2 className="animate-spin" /> : null} Pay {amount}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{note}</p>
    </div>
  );
}
