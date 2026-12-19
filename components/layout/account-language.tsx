"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { ME_KEY, useMe, type Me } from "@/lib/api/identity";
import { getLang, isLang, onLangChange, setLang } from "@/lib/i18n";

/**
 * The interface language follows the account on the server (spec section
 * 50.2): the account's language applies when the app opens, and a choice in
 * the language menu is saved to the account, so it follows the person to
 * every device and their notifications and emails are written in it. Renders
 * nothing; mounted in the app shell in server mode only.
 */
export function AccountLanguage() {
  const client = useQueryClient();
  const me = useMe().data;
  const account = me?.id ?? null;
  const saved = me?.locale;
  // The language the account holds, as far as this page knows.
  const known = useRef<string | null>(null);
  const appliedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!account || !isLang(saved)) return;
    known.current = saved;
    // Once per account per page load: a change made on another device shows here next time.
    if (appliedFor.current === account) return;
    appliedFor.current = account;
    if (getLang() !== saved) setLang(saved);
  }, [account, saved]);

  useEffect(() => {
    if (!account) return;
    return onLangChange((lang) => {
      if (known.current === null || lang === known.current) return;
      known.current = lang;
      void unwrap(api.PATCH("/v1/me/preferences", { body: { locale: lang } }))
        .then(({ data }) => client.setQueryData<Me | null>(ME_KEY, (old) => (old ? { ...old, locale: data.locale } : old)))
        // Not saved: this device still shows the choice, and the next change tries again.
        .catch(() => {
          known.current = null;
        });
    });
  }, [account, client]);

  return null;
}
