"use client";

import { EmptyState } from "@/components/common/empty-state";
import { ServerBulkRegister } from "@/components/vacation/server-bulk-register";
import { API_MODE } from "@/lib/api/mode";

/** Register a group (spec section 49.1.4.1). The public demo keeps single registration only. */
export default function VacationRegisterGroupPage() {
  if (!API_MODE) return <EmptyState title="Group registration is on the working version" description="In the demo, register one student at a time from Register." className="m-8" />;
  return <ServerBulkRegister />;
}
