import type { VacationBulkOrderRow } from "@/lib/api/vacation-bulk";
import type { VacationRegistrationRow } from "@/lib/api/vacation-public";
import { fmtDate, fmtDateTime } from "@/lib/helpers";
import { translateText } from "@/lib/i18n/dom-translator";
import { imagesToPdf } from "@/lib/pdf-images";
import type { PaymentMethod } from "@/lib/types";
import { PAYMENT_LABEL } from "@/lib/vacation";

/**
 * A Vacation Classes receipt (spec section 49.1.4): one student's
 * registration, or a group's. The same data is shown on screen, printed on
 * its own and downloaded as a PDF. Amounts come already formatted in the
 * batch's currency. Text in `name` fields is a person's own and is never
 * translated.
 */
export type ReceiptStatus = "paid" | "awaiting_payment" | "cancelled" | "refunded";

export interface ReceiptData {
  /** The payment reference: the receipt number. */
  number: string;
  status: ReceiptStatus;
  /** Under the name: a username, an email, a school. Values are the person's own. */
  billedTo: { name: string; lines: { label?: string; value: string }[] };
  /** Label and value: when it was paid, how, from which number or card. */
  payment: [string, string][];
  items: { name?: boolean; title: string; detail?: string; amount: string }[];
  total: string;
  /** Money paid back, already formatted with a minus sign. */
  refunds: { label: string; amount: string }[];
  notes: string[];
  platform: { name: string; supportEmail: string };
  /** The Vacation Classes as named in Settings, shown under the platform's name. */
  issuer?: string | null;
}

export const RECEIPT_STATUS: Record<ReceiptStatus, string> = { paid: "Paid", awaiting_payment: "Awaiting payment", cancelled: "Cancelled", refunded: "Refunded" };

const statusOf = (status: string, paid: boolean): ReceiptStatus => (status === "refunded" ? "refunded" : status === "cancelled" ? "cancelled" : paid || status === "paid" ? "paid" : "awaiting_payment");

function paymentRows(p: { method: string; phone?: string | null; last4?: string | null; paidAt?: string | null } | null | undefined): [string, string][] {
  if (!p) return [["Payment", "Not paid yet"]];
  return [
    ["Date paid", p.paidAt ? fmtDateTime(p.paidAt) : "—"],
    ["Paid with", PAYMENT_LABEL[p.method as PaymentMethod] ?? p.method],
    ...(p.phone ? [["Phone", p.phone] as [string, string]] : []),
    ...(p.last4 ? [["Card", `•••• ${p.last4}`] as [string, string]] : []),
  ];
}

const lines = (rows: [string | undefined, string | null | undefined][]) => rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));

/** What the student studies, as the receipt describes it. */
const selection = (bundle: string | null | undefined, subjects: string[]) => (bundle ? (subjects.length ? `${bundle}: ${subjects.join(", ")}` : bundle) : subjects.join(", "));

/** Subjects added after the place was paid for, a line each with its own payment (spec section 49.1.4.8). */
const addedItem = (names: string[], amount: string, paid: { method?: string; reference?: string; at: string }) => ({
  title: "Added subjects",
  detail: [names.join(", "), fmtDate(paid.at), paid.method ? PAYMENT_LABEL[paid.method as PaymentMethod] : null, paid.reference].filter(Boolean).join(" · "),
  amount,
});

/** One student's registration, from the server (`money` formats minor units). */
export function registrationReceipt(reg: VacationRegistrationRow, money: (minor: number) => string, platform: ReceiptData["platform"]): ReceiptData {
  const refunds = (reg.refunds ?? []).filter((r) => r.reason === "granted" && r.status === "completed");
  // Free subjects only: registered with nothing to pay, so no payment, but still a receipt.
  const first = reg.first_amount_minor ?? reg.amount_minor;
  const free = reg.status === "paid" && first === 0 && !reg.payment;
  const additions = (reg.additions ?? []).filter((a) => a.status !== "awaiting_payment");
  const added = new Set(additions.flatMap((a) => a.subject_ids));
  const what = [reg.batch_name, reg.class_name, reg.programme_name].filter(Boolean).join(" — ");
  return {
    number: reg.receipt_number ?? reg.payment?.reference ?? "—",
    status: statusOf(reg.status, !!reg.payment),
    billedTo: { name: reg.name, lines: lines([["Username:", reg.username], [undefined, reg.email], [undefined, reg.home_school_name]]) },
    payment: free ? [["Payment", "Nothing to pay"], ["Registered", fmtDateTime(reg.created_at)]] : paymentRows(reg.payment && { method: reg.payment.method, phone: reg.payment.phone, last4: reg.payment.last4, paidAt: reg.payment.paid_at }),
    items: [{ title: what || "Vacation Classes", detail: selection(reg.bundle_name, reg.subject_names.filter((_, i) => !added.has(reg.subject_ids[i]!))), amount: money(first) }, ...additions.map((a) => addedItem(a.subject_names, money(a.amount_minor), { method: a.payment?.method, reference: a.payment?.reference, at: a.added_at ?? a.created_at }))],
    total: money(reg.amount_minor),
    refunds: refunds.map((r) => ({ label: "Refunded", amount: `− ${money(r.amount_minor)}` })),
    notes: reg.join_code ? [`Your personal join code is ${reg.join_code}. Only you can use it, and only for this batch.`] : [],
    platform,
    issuer: reg.vacation_name,
  };
}

/** A group's registrations, paid for at once. */
export function groupReceipt(order: VacationBulkOrderRow, money: (minor: number) => string, platform: ReceiptData["platform"]): ReceiptData {
  return {
    number: order.payment?.reference ?? "—",
    status: statusOf(order.status, !!order.payment),
    billedTo: { name: order.payer_name, lines: lines([[undefined, order.payer_organisation], [undefined, order.payer_phone], [undefined, order.payer_email]]) },
    payment: paymentRows(order.payment && { method: order.payment.method, phone: order.payment.phone, last4: order.payment.last4, paidAt: order.payment.paid_at }),
    items: order.students.map((s) => ({ name: true, title: s.name, detail: [s.class_name, s.programme_name, selection(s.bundle_name, s.subject_names)].filter(Boolean).join(" · "), amount: money(s.amount_minor) })),
    total: money(order.amount_minor),
    refunds: [],
    notes: [order.student_count === 1 ? "1 student registered in this group." : `${order.student_count} students registered in this group.`],
    platform,
  };
}

/** The demo's registration, whose names are looked up by the page. */
export function demoReceipt(r: {
  reference?: string;
  status: ReceiptStatus;
  name: string;
  username?: string;
  homeSchool?: string;
  payment?: { method: PaymentMethod; paidAt: string; phone?: string; last4?: string };
  className?: string;
  programme?: string;
  bundle?: string;
  subjects: string[];
  /** What the place itself cost. */
  amount: string;
  additions: { subjects: string[]; amount: string; addedAt: string; payment?: { method: PaymentMethod; reference: string } }[];
  total: string;
  platform: ReceiptData["platform"];
}): ReceiptData {
  return {
    number: r.reference ?? "—",
    status: r.status,
    billedTo: { name: r.name, lines: lines([["Username:", r.username], [undefined, r.homeSchool]]) },
    payment: paymentRows(r.payment),
    items: [{ title: ["Vacation Classes", r.className, r.programme].filter(Boolean).join(" — "), detail: selection(r.bundle, r.subjects), amount: r.amount }, ...r.additions.map((a) => addedItem(a.subjects, a.amount, { method: a.payment?.method, reference: a.payment?.reference, at: a.addedAt }))],
    total: r.total,
    refunds: [],
    notes: [],
    platform: r.platform,
  };
}

// ------------------------------------------------------------------ the PDF

/** The receipt's colours: flat, and the same on screen and on paper. */
export const RECEIPT_TONE: Record<ReceiptStatus, { fg: string; bg: string }> = {
  paid: { fg: "#047857", bg: "#ecfdf5" },
  awaiting_payment: { fg: "#b45309", bg: "#fffbeb" },
  cancelled: { fg: "#475569", bg: "#f1f5f9" },
  refunded: { fg: "#475569", bg: "#f1f5f9" },
};
const NAVY = "#0b1a5b";
const INK = "#0f172a";
const MUTED = "#64748b";
const RULE = "#e2e8f0";

// A4 at 150 dots per inch.
const W = 1240;
const PAGE = 1754;
const M = 96;

/**
 * Draws the receipt on A4 pages, one under another on a tall canvas, then
 * hands each page to the PDF as a picture. Drawing it here, rather than
 * photographing the page, keeps it sharp and uses the page's own fonts, so
 * names in any script come out right.
 */
export async function downloadReceipt(data: ReceiptData, fileName: string): Promise<void> {
  const sans = getComputedStyle(document.body).fontFamily || "sans-serif";
  const serif = getComputedStyle(document.body).getPropertyValue("--font-source-serif").trim() || "serif";
  const font = (weight: number, size: number, family = sans) => [weight, size + "px", family].join(" ");
  await Promise.all([font(400, 26), font(600, 26), font(700, 26), font(700, 48, serif)].map((f) => document.fonts.load(f).catch(() => [])));
  const mark = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/brand/classroom-mark.png";
  });

  const t = (s: string) => translateText(s);
  const pass = (g: CanvasRenderingContext2D | null): number => {
    const scratch = g ?? document.createElement("canvas").getContext("2d")!;
    let y = M;
    /** Moves to the next page when `h` more doesn't fit on this one. */
    const room = (h: number) => {
      const top = Math.floor(y / PAGE) * PAGE;
      if (y + h > top + PAGE - M) y = top + PAGE + M;
    };
    const wrap = (text: string, width: number): string[] => {
      const lines: string[] = [];
      for (const para of text.split("\n")) {
        let line = "";
        for (const word of para.split(" ")) {
          const next = line ? `${line} ${word}` : word;
          if (line && scratch.measureText(next).width > width) {
            lines.push(line);
            line = word;
          } else line = next;
        }
        lines.push(line);
      }
      return lines;
    };
    const text = (s: string, x: number, size: number, weight = 400, color = INK, align: CanvasTextAlign = "left", family = sans) => {
      scratch.font = font(weight, size, family);
      if (!g) return;
      g.fillStyle = color;
      g.textAlign = align;
      g.textBaseline = "alphabetic";
      g.fillText(s, x, y);
    };
    const para = (s: string, x: number, width: number, size: number, weight = 400, color = INK, lead = 1.4) => {
      scratch.font = font(weight, size);
      for (const line of wrap(s, width)) {
        room(size * lead);
        y += size * lead;
        text(line, x, size, weight, color);
      }
    };
    const rule = (color = RULE, width = 2) => {
      if (g) {
        g.fillStyle = color;
        g.fillRect(M, y, W - 2 * M, width);
      }
    };

    // Header: the platform, and what this is.
    if (g && mark) g.drawImage(mark, M, y, 88, 88);
    y += 50;
    text(data.platform.name, M + 108, 34, 700, NAVY);
    text(t("Receipt").toUpperCase(), W - M, 48, 700, NAVY, "right", serif);
    y += 34;
    // The Vacation Classes' own name as set in Settings is the person's own text: not translated.
    text(data.issuer ? data.issuer : t("Vacation Classes"), M + 108, 24, 400, MUTED);
    scratch.font = font(600, 24);
    text(`${t("No.")} ${data.number}`, W - M, 24, 600, INK, "right");
    y += 40;
    rule(NAVY, 6);

    // Status, as a flat stamp.
    y += 44;
    const tone = RECEIPT_TONE[data.status];
    const label = t(RECEIPT_STATUS[data.status]).toUpperCase();
    scratch.font = font(700, 24);
    const pw = scratch.measureText(label).width + 48;
    if (g) {
      g.fillStyle = tone.bg;
      g.fillRect(M, y, pw, 52);
      g.fillStyle = tone.fg;
      g.fillRect(M, y, 6, 52);
    }
    y += 35;
    text(label, M + 26, 24, 700, tone.fg);
    y += 40;

    // Billed to, and the payment.
    const col = (W - 2 * M - 48) / 2;
    const top = y;
    y += 30;
    text(t("Billed to").toUpperCase(), M, 20, 700, MUTED);
    para(data.billedTo.name, M, col, 30, 600);
    for (const l of data.billedTo.lines) para(l.label ? `${t(l.label)} ${l.value}` : l.value, M, col, 24, 400, MUTED);
    const left = y;
    y = top + 30;
    const x2 = M + col + 48;
    text(t("Payment").toUpperCase(), x2, 20, 700, MUTED);
    for (const [k, v] of data.payment) {
      y += 38;
      text(t(k), x2, 24, 400, MUTED);
      text(t(v), W - M, 24, 600, INK, "right");
    }
    y = Math.max(left, y) + 48;

    // What was paid for.
    room(60);
    if (g) {
      g.fillStyle = "#f8fafc";
      g.fillRect(M, y, W - 2 * M, 52);
    }
    y += 35;
    text(t("Description").toUpperCase(), M + 20, 20, 700, MUTED);
    text(t("Amount").toUpperCase(), W - M - 20, 20, 700, MUTED, "right");
    y += 17;
    const descW = W - 2 * M - 300;
    for (const item of data.items) {
      scratch.font = font(600, 26);
      const titleLines = wrap(item.name ? item.title : t(item.title), descW);
      scratch.font = font(400, 22);
      const detailLines = item.detail ? wrap(item.detail, descW) : [];
      room(titleLines.length * 36 + detailLines.length * 31 + 40);
      const start = y;
      y += 20;
      titleLines.forEach((l, i) => {
        y += 36;
        text(l, M + 20, 26, 600);
        if (i === 0) text(item.amount, W - M - 20, 26, 600, INK, "right");
      });
      detailLines.forEach((l) => {
        y += 31;
        text(l, M + 20, 22, 400, MUTED);
      });
      y += 22;
      if (y > start) rule();
    }

    // Total, and anything paid back.
    room(80 + data.refunds.length * 44);
    y += 56;
    text(t("Total"), W - M - 320, 28, 700, INK, "right");
    text(data.total, W - M - 20, 34, 700, NAVY, "right");
    for (const r of data.refunds) {
      y += 44;
      text(t(r.label), W - M - 320, 24, 400, MUTED, "right");
      text(r.amount, W - M - 20, 24, 600, INK, "right");
    }
    y += 30;

    // Notes, each in a shaded box with a bar down its side.
    for (const note of data.notes) {
      scratch.font = font(400, 24);
      const lines = wrap(t(note), W - 2 * M - 60);
      const h = lines.length * 34 + 30;
      y += 24;
      room(h);
      if (g) {
        g.fillStyle = "#f8fafc";
        g.fillRect(M, y, W - 2 * M, h);
        g.fillStyle = NAVY;
        g.fillRect(M, y, 6, h);
      }
      y += 8;
      for (const line of lines) {
        y += 34;
        text(line, M + 30, 24, 400, INK);
      }
      y += 22;
    }

    // Footer.
    y += 60;
    room(160);
    rule();
    y += 10;
    para(t("Thank you. Keep this receipt for your records."), M, W - 2 * M, 22, 600, INK);
    const contact = data.platform.supportEmail ? `${t("Questions about this payment?")} ${data.platform.supportEmail}` : "";
    if (contact) para(contact, M, W - 2 * M, 22, 400, MUTED);
    para(`${t("Issued by")} ${data.platform.name} · ${t(fmtDateTime(new Date().toISOString()))}`, M, W - 2 * M, 22, 400, MUTED);
    return y + M;
  };

  const height = Math.ceil(pass(null) / PAGE) * PAGE;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = height;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, height);
  pass(g);

  const pages = Array.from({ length: height / PAGE }, (_, i) => {
    const page = document.createElement("canvas");
    page.width = W;
    page.height = PAGE;
    page.getContext("2d")!.drawImage(canvas, 0, i * PAGE, W, PAGE, 0, 0, W, PAGE);
    return { jpeg: page.toDataURL("image/jpeg", 0.92), width: W, height: PAGE };
  });
  const url = URL.createObjectURL(imagesToPdf(pages, 595));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
