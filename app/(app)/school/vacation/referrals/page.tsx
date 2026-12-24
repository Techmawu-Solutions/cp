"use client";

import { NoBatch } from "@/components/vacation/no-batch";
import { ReferralsPageView, ServerReferrals } from "@/components/vacation/referrals";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { usesApi } from "@/lib/api/mode";
import { uid } from "@/lib/helpers";
import { cleanCode, codeProblems, randomCode, referralReport } from "@/lib/referrals";
import { useCurrentUser, useScope } from "@/lib/session";
import { useStore } from "@/lib/store";
import { useVacationMoney } from "@/lib/vacation";

/** Who brought students to a vacation batch, and how they heard about it (spec section 49.1.4.6). */
export default function ReferralsPage() {
  return <VacationGuard>{usesApi("school") ? <ServerReferrals /> : <DemoReferrals />}</VacationGuard>;
}

function DemoReferrals() {
  const { schoolId, sessionId } = useScope();
  const canEdit = !!useCurrentUser()?.can("vacation.registrations");
  const money = useVacationMoney();
  const codes = useStore((s) => s.vacationReferralCodes).filter((c) => c.schoolId === schoolId);
  const all = useStore((s) => s.vacationRegistrations);
  const registrations = all.filter((r) => r.sessionId === sessionId);
  const usedCodes = new Set(all.flatMap((r) => r.referralCodeId ?? []));
  const users = useStore((s) => s.users);
  if (!schoolId || !sessionId) return <NoBatch />;
  return (
    <ReferralsPageView
      report={referralReport({ currency: money.currency, codes, registrations, usedCodes, user: (id) => users.find((u) => u.id === id) })}
      canEdit={canEdit}
      onAdd={async (name, typed) => {
        const st = useStore.getState();
        const code = cleanCode(typed) || randomCode();
        if (codes.some((c) => c.code === code)) throw new Error("This code is already in use. Choose another.");
        st.insert("vacationReferralCodes", { id: uid("vref"), schoolId, code, name, active: true, createdAt: new Date().toISOString() });
        st.audit({ schoolId, action: "Referral code added", target: `${code}: ${name}`, category: "user" });
        return code;
      }}
      onCheck={async (rows) => codeProblems(rows, codes.map((c) => c.code))}
      onUpload={async (rows) => {
        const st = useStore.getState();
        const bad = new Set(codeProblems(rows, codes.map((c) => c.code)).map((p) => p.row));
        const good = rows.filter((_, i) => !bad.has(i));
        for (const r of good) st.insert("vacationReferralCodes", { id: uid("vref"), schoolId, code: cleanCode(r.code) || randomCode(), name: r.name.trim(), active: true, createdAt: new Date().toISOString() });
        st.audit({ schoolId, action: "Referral codes uploaded", target: String(good.length), category: "user" });
        return good.length;
      }}
      onSetActive={async (id, active) => useStore.getState().update("vacationReferralCodes", id, { active })}
      onDelete={async (c) => {
        const st = useStore.getState();
        st.remove("vacationReferralCodes", c.id);
        st.audit({ schoolId, action: "Referral code deleted", target: `${c.code}: ${c.owner}`, category: "user" });
      }}
    />
  );
}
