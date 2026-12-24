"use client";

import { Suspense } from "react";
import { MessageCenter } from "@/components/messages/message-center";

/** SMS, WhatsApp and email to many people (spec section 41.5). */
export default function MessageCenterPage() {
  return (
    <Suspense>
      <MessageCenter />
    </Suspense>
  );
}
