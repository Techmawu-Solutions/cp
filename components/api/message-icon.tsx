"use client";

import { MessageSquare } from "lucide-react";
import { LinkButton } from "@/components/common/link-button";
import { useApiUnreadMessages } from "@/lib/sources/chat";

/**
 * The top bar's message icon on the server (spec section 41.1): unread
 * messages in chats the person hasn't muted, read every half minute. The demo
 * has MessageBell, with the latest chats and forum activity.
 */
export function ApiMessageIcon() {
  const unread = useApiUnreadMessages(true);
  return (
    <LinkButton href="/messages" variant="ghost" size="icon" className="relative" aria-label={`Messages (${unread} unread)`} title="Messages">
      <MessageSquare />
      {unread > 0 && <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground">{unread > 9 ? "9+" : unread}</span>}
    </LinkButton>
  );
}
