"use client";

import { ServerVacationJoin } from "@/components/vacation/server-join";
import { API_MODE } from "@/lib/api/mode";
import { EmptyState } from "@/components/common/empty-state";

/** Personal join code (spec section 49.1.4.2). The demo places paid students at once. */
export default function VacationJoinPage() {
  if (!API_MODE)
    return <EmptyState title="Join codes aren't used in the demo" description="In the demo, a paid student is placed in the class they chose. On the working version, a full class gives that student a personal join code." className="m-8" />;
  return <ServerVacationJoin />;
}
