import { fmtDateLong } from "@/lib/helpers";
import type { VacationCataloguePage } from "@/lib/api/vacation-public";

type Dates = Pick<VacationCataloguePage, "registration">;

/** True once the last day to register has passed (spec section 49.1.2). Older servers don't say, and only send a batch that is open. */
export const registrationEnded = (page: Dates) => page.registration?.open === false;

export const endedText = (page: Dates) => (page.registration?.closes_on ? `Registration ended on ${fmtDateLong(page.registration.closes_on)}` : "Registration has ended");
