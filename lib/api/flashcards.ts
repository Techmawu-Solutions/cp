"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/api/client";
import { usesApi } from "@/lib/api/mode";
import { retryUnlessRefused, schoolKey, scope } from "@/lib/api/workspace";
import type { cardsToSave, Rating } from "@/lib/flashcards";
import { useScope } from "@/lib/session";
import type { ID } from "@/lib/types";

/** Flashcards on the server (cp spec section 30.4). The demo has none. */

export type ApiDeck = components["schemas"]["DeckResource"];
export interface DeckFields {
  title: string;
  description: string;
  sectionId: ID | null;
  published: boolean;
}

const on = (schoolId: ID | null, sessionId: ID | null) => usesApi("school") && !!schoolId && !!sessionId;
const decksKey = (schoolId: ID | null, ...rest: (string | null)[]) => schoolKey(schoolId, "flashcards", ...rest);

/** The viewer's decks: a teacher's class decks, or a student's class decks and their own. */
export function useApiDecks() {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: decksKey(schoolId, sessionId),
    queryFn: async () => (await unwrap(api.GET("/v1/flashcards/decks", { headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

/** One deck with its cards. */
export function useApiDeck(id: ID) {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: decksKey(schoolId, sessionId, id),
    queryFn: async () => (await unwrap(api.GET("/v1/flashcards/decks/{deck}", { params: { path: { deck: id } }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    retry: retryUnlessRefused,
  });
}

/**
 * The cards for one go. Read once and never again while they're being
 * studied, or answered cards would come back; `go` asks for the next lot.
 */
export function useApiStudy(deckId: ID | null, go: number) {
  const { schoolId, sessionId } = useScope();
  return useQuery({
    queryKey: ["flashcard-study", schoolId, sessionId, deckId, go],
    queryFn: async () => (await unwrap(api.GET("/v1/flashcards/study", { params: { query: deckId ? { deck_id: deckId } : {} }, headers: scope(schoolId!, sessionId) }))).data,
    enabled: on(schoolId, sessionId),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: retryUnlessRefused,
  });
}

export function useDeckActions() {
  const { schoolId, sessionId } = useScope();
  const client = useQueryClient();
  const headers = () => scope(schoolId!, sessionId);
  const refresh = () => client.invalidateQueries({ queryKey: decksKey(schoolId) });
  const body = (f: DeckFields) => ({ title: f.title.trim(), description: f.description.trim() || null, section_id: f.sectionId, status: f.published ? ("published" as const) : ("draft" as const) });
  const keep = (deck: ApiDeck) => {
    client.setQueryData(decksKey(schoolId, sessionId, deck.id), deck);
    void client.invalidateQueries({ queryKey: decksKey(schoolId, sessionId), exact: true });
    return deck;
  };
  return {
    create: async (courseId: ID, f: DeckFields) => keep((await unwrap(api.POST("/v1/flashcards/decks", { headers: headers(), body: { course_id: courseId, ...body(f) } }))).data),
    update: async (id: ID, f: DeckFields) => keep((await unwrap(api.PATCH("/v1/flashcards/decks/{deck}", { params: { path: { deck: id } }, headers: headers(), body: body(f) }))).data),
    saveCards: async (id: ID, cards: ReturnType<typeof cardsToSave>) =>
      keep((await unwrap(api.PUT("/v1/flashcards/decks/{deck}/cards", { params: { path: { deck: id } }, headers: headers(), body: { cards } }))).data),
    /** Cards an AI model suggests from lessons. Nothing is saved. */
    suggest: async (id: ID, lessonIds: ID[], count: number) => (await unwrap(api.POST("/v1/flashcards/decks/{deck}/suggestions", { params: { path: { deck: id } }, headers: headers(), body: { lesson_ids: lessonIds, count } }))).data,
    remove: async (id: ID) => {
      await unwrap(api.DELETE("/v1/flashcards/decks/{deck}", { params: { path: { deck: id } }, headers: headers() }));
      client.removeQueries({ queryKey: decksKey(schoolId, sessionId, id) });
      void client.invalidateQueries({ queryKey: decksKey(schoolId, sessionId), exact: true });
    },
    review: async (cardId: ID, rating: Rating) => {
      const reply = (await unwrap(api.POST("/v1/flashcards/cards/{flashcard}/reviews", { params: { path: { flashcard: cardId } }, headers: headers(), body: { rating } }))).data;
      void refresh();
      return reply;
    },
  };
}
