"use client";

import { useParams } from "next/navigation";
import { DeckPage } from "@/components/flashcards/deck-page";

/** One deck and its cards (spec section 30.4). */
export default function TeacherDeckPage() {
  const { id } = useParams<{ id: string }>();
  return <DeckPage id={id} portal="teacher" />;
}
