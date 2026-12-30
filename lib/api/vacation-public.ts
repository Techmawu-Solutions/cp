"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, unwrap } from "@/lib/api/client";
import { API_MODE } from "@/lib/api/mode";
import { takeEarlyVacation } from "@/lib/api/early-start";
import { ME_KEY, type Me } from "@/lib/api/identity";
import { chooseWorkspace } from "@/lib/workspace-choice";
import { retryUnlessRefused } from "@/lib/api/workspace";
import type { GroupLink } from "@/lib/group-links";
import type { HeardFrom } from "@/lib/referrals";
import type { PaymentMethod } from "@/lib/types";
import type { BundlePlan } from "@/lib/vacation-rules";

/** Public Vacation Classes catalogue, registration and payment (spec sections 49.1.0 and 49.1.4). */

export type VacationCountryRow = { code: string; name: string; currency: string };
export type VacationCataloguePage = {
  country: VacationCountryRow;
  school: { id: string; name: string };
  session: { id: string; name: string; start_date: string; end_date: string };
  /** `open` is false once the last day to register has passed; the page still shows the batch. Older servers leave it out. */
  registration?: { open: boolean; opens_on: string | null; closes_on: string | null };
  currency: string;
  payment_methods: PaymentMethod[];
  payment_driver?: string;
  card_checkout?: "form" | "hosted";
  /** Paystack's test Mobile Money number while a test key is set; null with a live key. Older servers leave it out. */
  test_phone?: string | null;
  /** What the junior high exam number is called here, outside Ghana; null = the usual name (spec section 22.1). */
  exam_number_name?: string | null;
  /** asks_programme: applicants say which programme they do, out of programme_ids (spec section 49.1.4). Older servers leave these out. */
  classes: { id: string; name: string; level: string; capacity: number; asks_programme?: boolean; programme_ids?: string[] }[];
  programmes?: { id: string; name: string }[];
  /** programme_id: null for core subjects. */
  subjects: { id: string; name: string; code: string; color: string | null; programme_id?: string | null }[];
  /** compulsory: in every registration for its classes (spec section 49.1.3). Older servers leave it out. */
  prices: { subject_id: string; fee_minor: number; compulsory?: boolean; free?: boolean; surcharge_minor?: number; class_ids: string[] }[];
  /** "bundle": a price for a number of subjects (spec section 49.1.3), given in bundle_plans with the markup. Older servers leave both out. */
  price_by?: "subject" | "bundle";
  bundle_plans?: { class_id: string | null; extra_minor: number; sizes: { subjects: number; price_minor: number }[] }[];
  /** The fewest subjects a registration needs, compulsory ones included. Older servers leave it out (1). */
  min_subjects?: number;
  bundles: { id: string; name: string; description: string; price_minor: number; class_ids: string[]; subject_ids: string[]; active: boolean; featured: boolean }[];
  /** The batch's teachers, unless the coordinator hides them (spec section 49.1.5). Older servers leave it out. */
  teachers?: { id: string; name: string; photo_url: string | null; avatar_color: string; specialization: string | null; subjects: string[] }[];
};
export type VacationSchoolRow = { id: string; name: string; categories: string[] };
export type VacationRegistrationRow = {
  id: string;
  session_id: string;
  user_id: string;
  student_id: string;
  name: string;
  username: string | null;
  email: string | null;
  class_id: string | null;
  class_name: string | null;
  /** The student's own programme (spec section 49.1.4). Older servers leave it out. */
  programme_id?: string | null;
  programme_name?: string | null;
  /** The class as chosen: the first of classes made because it was full (spec section 49.1.4.2). Older servers leave it out. */
  choice_class_id?: string | null;
  /** The Vacation Classes as named in Settings, and the batch (for the receipt). */
  vacation_name?: string | null;
  batch_name?: string | null;
  /** The payment reference, or for a free registration a fixed EVF… number. */
  receipt_number?: string | null;
  bundle_id: string | null;
  bundle_name: string | null;
  subject_ids: string[];
  subject_names: string[];
  amount_minor: number;
  /** What the place itself cost, without subjects added since. Older servers leave it and the additions out. */
  first_amount_minor?: number;
  additions?: VacationAdditionRow[];
  currency: string;
  status: string;
  source: string;
  home_school_id: string | null;
  home_school_name: string | null;
  home_school_type: string | null;
  /** The junior high exam number, on the coordinator's list only. */
  jhs_index_number?: string | null;
  refund_requested_at: string | null;
  refund_reason: string | null;
  refunded_at: string | null;
  created_at: string;
  placed: boolean;
  join_code_waiting: boolean;
  join_code: string | null;
  /** The groups to join once the place is confirmed (spec section 49.1.4.5). Older servers leave it out. */
  group_links?: GroupLink[];
  /** The student's own code to share, once their place is confirmed (spec section 49.1.4.6). Older servers leave it out. */
  my_referral?: { code: string; country: string; joined: number } | null;
  /** Who referred them and how they heard about us, on the coordinator's list only. */
  referral_code?: string | null;
  referred_by?: string | null;
  heard_from?: string | null;
  heard_from_other?: string | null;
  bulk_order_id?: string | null;
  payment_status?: string;
  checkout_url?: string | null;
  payment_display?: string | null;
  payment: { method: string; reference: string; status: string; phone: string | null; last4: string | null; paid_at: string | null } | null;
  /** The newest payment attempt, so a failed one shows at once. */
  latest_payment?: { method: string; reference: string; status: string; created_at: string } | null;
  refunds?: VacationRefundRow[];
};
/** Money going back (spec section 49.1.4.3). Only "completed" means it was paid back. */
export type VacationRefundRow = {
  id: string;
  reason: "granted" | "duplicate" | "late";
  status: "processing" | "completed" | "failed" | "manual";
  amount_minor: number;
  currency: string;
  reference: string | null;
  note: string | null;
  created_at: string;
  settled_at: string | null;
};

/** Subjects added to a paid registration, with their own payment (spec section 49.1.4.8). */
export type VacationAdditionRow = {
  id: string;
  status: "awaiting_payment" | "paid" | "refunded";
  subject_ids: string[];
  subject_names: string[];
  amount_minor: number;
  currency: string;
  created_at: string;
  added_at: string | null;
  payment: VacationRegistrationRow["payment"];
  latest_payment: VacationRegistrationRow["latest_payment"];
};
/** What can still be added to a registration, or why nothing can. */
export type VacationAddable = {
  open: boolean;
  reason: string | null;
  until: string;
  /** Some classes of the batch were recorded already. */
  recordings: boolean;
  payment: { country: string; methods: string[]; driver: string; card_checkout: "form" | "hosted"; test_phone: string | null };
  /** In a batch that prices by the number of subjects: places already paid for, and the price of each subject after them. */
  bundle?: { places_left: number; extra_minor: number } | null;
  subjects: { id: string; name: string; color: string | null; fee_minor: number; free?: boolean; surcharge_minor?: number }[];
};

/** The bundle prices in minor units, or none when the batch charges by subject. */
export const plansOf = (page: Pick<VacationCataloguePage, "price_by" | "bundle_plans">): BundlePlan[] =>
  page.price_by === "bundle" ? (page.bundle_plans ?? []).map((p) => ({ classId: p.class_id, extra: p.extra_minor, sizes: p.sizes.map((s) => ({ subjects: s.subjects, price: s.price_minor })) })) : [];

const COUNTRY_KEY = "vacation-country";

export function storedVacationCountry(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(COUNTRY_KEY);
}

export function storeVacationCountry(code: string) {
  window.localStorage.setItem(COUNTRY_KEY, code.toUpperCase());
}

export function useVacationCountries() {
  return useQuery({
    queryKey: ["vacation-countries"],
    queryFn: async () => {
      const ask = () => unwrap(api.GET("/v1/vacation/countries"));
      const res = (await takeEarlyVacation<Awaited<ReturnType<typeof ask>>>("countries")) ?? (await ask());
      // Older servers don't send the country of the visitor's connection.
      return { countries: res.data as VacationCountryRow[], detected: res.meta?.detected_country ?? null };
    },
    enabled: API_MODE,
    retry: retryUnlessRefused,
  });
}

export function useVacationCatalogue(country: string | null) {
  return useQuery({
    queryKey: ["vacation-catalogue", country],
    queryFn: async () => {
      const early = await takeEarlyVacation<{ data: VacationCataloguePage }>(`catalogue ${country!.toUpperCase()}`);
      if (early) return early.data;
      try {
        return (await unwrap(api.GET("/v1/vacation/catalogue", { params: { query: { country: country! } } }))).data as VacationCataloguePage;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.status === 409)) return null;
        throw e;
      }
    },
    enabled: API_MODE && !!country,
    retry: retryUnlessRefused,
  });
}

export function useVacationSchools(country: string | null, level: string | null) {
  return useQuery({
    queryKey: ["vacation-schools", country, level],
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/schools", { params: { query: { country: country!, ...(level ? { level } : {}) } } }))).data as VacationSchoolRow[],
    enabled: API_MODE && !!country && !!level,
    retry: retryUnlessRefused,
  });
}

/**
 * Whether a new student can register with this email (GET vacation/email-check),
 * asked once the student stops typing for a moment. `taken` is true only when
 * the server says so; a check that fails says nothing, and registering checks again.
 */
export function useVacationEmailTaken(email: string) {
  const [settled, setSettled] = useState("");
  const trimmed = email.trim().toLowerCase();
  useEffect(() => {
    const t = setTimeout(() => setSettled(trimmed), 700);
    return () => clearTimeout(t);
  }, [trimmed]);
  const valid = /^\S+@\S+\.\S+$/.test(settled);
  const query = useQuery({
    queryKey: ["vacation-email-check", settled],
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/email-check", { params: { query: { email: settled } } }))).data,
    enabled: API_MODE && valid,
    retry: false,
    staleTime: 60_000,
  });
  return settled === trimmed && valid && query.data?.available === false;
}

export function useMyVacationRegistrations(enabled: boolean) {
  return useQuery({
    queryKey: ["vacation-mine"],
    queryFn: async () => (await unwrap(api.GET("/v1/vacation/mine"))).data as VacationRegistrationRow[],
    enabled: API_MODE && enabled,
    retry: retryUnlessRefused,
  });
}

const idempotency = () => ({ "Idempotency-Key": crypto.randomUUID() });

export async function startVacationRegistration(body: {
  country: string;
  class_id: string;
  programme_id?: string | null;
  bundle_id?: string | null;
  subject_ids?: string[];
  referral_code?: string | null;
  heard_from?: HeardFrom | null;
  heard_from_other?: string | null;
  new_student?: {
    first_name: string;
    middle_name?: string | null;
    last_name: string;
    gender: "M" | "F";
    date_of_birth?: string | null;
    email: string;
    phone: string;
    home_school_type: "Primary" | "JHS" | "SHS";
    home_school_id?: string | null;
    home_school_name?: string | null;
    guardian_name: string;
    guardian_phone: string;
    jhs_index_number?: string | null;
    password: string;
  };
}): Promise<VacationRegistrationRow> {
  const res = await unwrap(api.POST("/v1/vacation/registrations", { headers: idempotency(), body }));
  return (res as { data: VacationRegistrationRow }).data;
}

export async function payVacationRegistration(id: string, body: { method: Exclude<PaymentMethod, "cash">; phone?: string | null; card_last4?: string | null }): Promise<VacationRegistrationRow> {
  return (await unwrap(api.POST("/v1/vacation/registrations/{registration}/pay", { params: { path: { registration: id } }, headers: idempotency(), body }))).data as VacationRegistrationRow;
}

/** The student goes back from payment and changes their class, bundle or subjects (cpback ChangeRegistrationChoice). */
export async function changeVacationChoice(id: string, body: { class_id: string; programme_id?: string | null; bundle_id?: string | null; subject_ids?: string[] }): Promise<VacationRegistrationRow> {
  return (await unwrap(api.PUT("/v1/vacation/registrations/{registration}/choice", { params: { path: { registration: id } }, body }))).data as VacationRegistrationRow;
}

export async function getAddableSubjects(id: string): Promise<VacationAddable> {
  return (await unwrap(api.GET("/v1/vacation/registrations/{registration}/addable", { params: { path: { registration: id } } }))).data as VacationAddable;
}

/** Adds subjects to a paid registration and pays for them; read the registration again to follow the payment. */
export async function addVacationSubjects(id: string, body: { subject_ids: string[]; method?: Exclude<PaymentMethod, "cash">; phone?: string; card_last4?: string }): Promise<VacationRegistrationRow> {
  return (await unwrap(api.POST("/v1/vacation/registrations/{registration}/additions", { params: { path: { registration: id } }, headers: idempotency(), body }))).data as unknown as VacationRegistrationRow;
}

export async function getVacationRegistration(id: string): Promise<VacationRegistrationRow> {
  return (await unwrap(api.GET("/v1/vacation/registrations/{registration}", { params: { path: { registration: id } } }))).data as VacationRegistrationRow;
}

export async function joinVacationWithCode(code: string): Promise<VacationRegistrationRow> {
  return (await unwrap(api.POST("/v1/vacation/join", { body: { code } }))).data as VacationRegistrationRow;
}

export async function requestVacationRefund(id: string, reason?: string): Promise<VacationRegistrationRow> {
  return (await unwrap(api.POST("/v1/vacation/registrations/{registration}/refund-request", { params: { path: { registration: id } }, body: reason ? { reason } : {} }))).data as VacationRegistrationRow;
}

export function useRefreshMe() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ME_KEY });
}

/** After a place is confirmed: works in Vacation Classes from now on, also for a student whose own school is on the platform (spec section 49.1.1). */
export function useOpenVacationClasses() {
  const client = useQueryClient();
  return async () => {
    await client.invalidateQueries({ queryKey: ME_KEY });
    const me = client.getQueryData<Me | null>(ME_KEY);
    chooseWorkspace(me?.workspaces.find((w) => w.kind === "vacation" && !w.home)?.id ?? null);
  };
}

export function usePayVacation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { method: Exclude<PaymentMethod, "cash">; phone?: string | null; card_last4?: string | null } }) => payVacationRegistration(id, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["vacation-mine"] });
      void client.invalidateQueries({ queryKey: ME_KEY });
    },
  });
}
