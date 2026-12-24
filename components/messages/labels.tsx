import { Mail, MessageCircle, MessageSquareText, type LucideIcon } from "lucide-react";
import type { AudienceBy, AudienceTo, Channel, MessageRow, PaymentFilter } from "@/lib/message-center";

export const CHANNEL: Record<Channel, { label: string; hint: string; icon: LucideIcon }> = {
  sms: { label: "SMS", hint: "A text to the phone. It costs money for each text.", icon: MessageSquareText },
  whatsapp: { label: "WhatsApp", hint: "Prepared for you: you open each chat and press Send.", icon: MessageCircle },
  email: { label: "Email", hint: "With your logo, to people who have an email address.", icon: Mail },
};

export const TO: Record<AudienceTo, string> = { students: "Students", guardians: "Parents and guardians", teachers: "Teachers" };

export const BY: Record<AudienceBy, string> = { all: "Everyone", programmes: "Chosen programmes", classes: "Chosen classes", subjects: "Chosen subjects", people: "People I pick" };

export const PAYMENT: Record<PaymentFilter, string> = { paid: "Registered and paid", unpaid: "Not paid yet", any: "Paid or not" };

export const FIELD: Record<string, string> = {
  first_name: "First name",
  name: "Full name",
  guardian_name: "Parent or guardian's name",
  class: "Class",
  school: "School",
  session: "Session",
  amount: "Registration fee",
  group_links: "Group links",
};

export const REASON: Record<string, string> = {
  no_partner: "SMS is not set up for this country",
  bad_number: "Not a phone number that can be texted",
  undelivered: "The network could not deliver it",
  refused: "The SMS partner did not accept it",
  email: "The email could not be sent",
};

export const FAILURE: Record<string, string> = {
  session_closed: "Not sent: the session closed first",
  nobody: "Not sent: nobody could be reached",
  error: "Not sent: something went wrong. Send it again.",
};

/** Who a message was for, in a few words. */
export function AudienceText({ message }: { message: MessageRow }) {
  const names = message.names.slice(0, 3).join(", ") + (message.names.length > 3 ? ` +${message.names.length - 3}` : "");
  return (
    <>
      {message.to.map((t, i) => (
        <span key={t}>
          {i > 0 && ", "}
          <span>{TO[t]}</span>
        </span>
      ))}
      {" · "}
      {message.by === "all" ? <span>Everyone</span> : <span data-no-translate>{names}</span>}
    </>
  );
}
