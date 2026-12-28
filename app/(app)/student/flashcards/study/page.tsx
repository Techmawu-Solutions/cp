"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Study } from "@/components/flashcards/study";

export default function StudyFlashcardsPage() {
  return (
    <Suspense>
      <StudyPage />
    </Suspense>
  );
}

function StudyPage() {
  const deck = useSearchParams().get("deck");
  return <Study key={deck ?? "all"} deckId={deck} />;
}
