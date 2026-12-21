"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/common/empty-state";
import { FullPageLoader } from "@/components/common/full-page-loader";
import { ServerBulkReceipt } from "@/components/vacation/server-bulk-register";
import { API_MODE } from "@/lib/api/mode";

/** A group's receipt: pay later, print, and download sign-in slips (spec section 49.1.4.1). */
export default function VacationBulkReceiptPage() {
  if (!API_MODE) return <EmptyState title="Group registration is on the working version" className="m-8" />;
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Receipt />
    </Suspense>
  );
}

function Receipt() {
  const { id } = useParams<{ id: string }>();
  const pay = useSearchParams().get("pay") === "1";
  return <ServerBulkReceipt id={id} startPay={pay} />;
}
