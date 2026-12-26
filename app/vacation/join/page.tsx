"use client";

import { ServerVacationJoin } from "@/components/vacation/server-join";
import { API_MODE } from "@/lib/api/mode";
import { EmptyState } from "@/components/common/empty-state";

/** Personal join code (spec section 49.1.4.2). The demo places paid students at once. */
export default function VacationJoinPage() {
  if (!API_MODE)
    return <EmptyState title="Join codes aren't used in the demo" description="A paid student is placed in a class at once, so no code is needed." className="m-8" />;
  return <ServerVacationJoin />;
}
