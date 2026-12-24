"use client";

import { DemoRegistrationMessage, ServerRegistrationMessage } from "@/components/vacation/registration-message";
import { VacationGuard } from "@/components/vacation/vacation-guard";
import { usesApi } from "@/lib/api/mode";

/** What students are told once their vacation place is confirmed (spec section 49.1.4.7). */
export default function RegistrationMessagePage() {
  return <VacationGuard>{usesApi("school") ? <ServerRegistrationMessage /> : <DemoRegistrationMessage />}</VacationGuard>;
}
