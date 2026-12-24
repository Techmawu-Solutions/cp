"use client";

import { NoBatch } from "@/components/vacation/no-batch";
import { ReferralsPageView, ServerReferrals } from "@/components/vacation/referrals";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { usesApi } from "@/lib/api/mode";
import { uid } from "@/lib/helpers";
import { cleanCode, randomCode, referralReport } from "@/lib/referrals";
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
  const registrations = useStore((s) => s.vacationRegistrations).filter((r) => r.sessionId === sessionId);
  const users = useStore((s) => s.users);
  if (!schoolId || !sessionId) return <NoBatch />;
  return (
    <ReferralsPageView
      report={referralReport({ currency: money.currency, codes, registrations, user: (id) => users.find((u) => u.id === id) })}
      canEdit={canEdit}
      onAdd={async (name, typed) => {
        const st = useStore.getState();
        const code = cleanCode(typed) || randomCode();
        if (codes.some((c) => c.code === code)) throw new Error("This code is already in use. Choose another.");
        st.insert("vacationReferralCodes", { id: uid("vref"), schoolId, code, name, active: true, createdAt: new Date().toISOString() });
        st.audit({ schoolId, action: "Referral code added", target: `${code}: ${name}`, category: "user" });
        return code;
      }}
      onSetActive={async (id, active) => useStore.getState().update("vacationReferralCodes", id, { active })}
    />
  );
}
