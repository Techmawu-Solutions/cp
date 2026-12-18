"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { MathText } from "@/components/common/math-text";
import { ZoomableImage } from "@/components/common/zoomable-image";
import { answerText } from "@/lib/questions";
import type { Question } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One question in a student's handed-in work (spec section 37): their answer,
 * the marks it earned once marked, and the correct answer when it's shown.
 */
export function AnswerReview({ q, index, given, earned, correct }: { q: Question; index: number; given: string | undefined; earned: number | null; correct: string | null }) {
  const right = earned != null && earned >= q.marks;
  return (
    <Card size="sm">
      <CardContent className="space-y-1 text-sm">
        <p className="flex items-start gap-2 font-medium">
          <span className="text-muted-foreground">{index + 1}.</span> <MathText className="flex-1" text={q.type === "drag_words" ? q.prompt.replace(/_{3,}/g, "____") : q.prompt} />
          {earned != null && (
            <span className={cn("flex shrink-0 items-center gap-1 text-xs tabular-nums", right ? "text-emerald-700 dark:text-emerald-400" : earned > 0 ? "text-amber-700 dark:text-amber-400" : "text-red-700 dark:text-red-400")}>
              {right ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {earned}/{q.marks}
            </span>
          )}
        </p>
        {q.image && <ZoomableImage src={q.image} alt={q.imageAlt} className="my-1 block w-fit max-w-xs" />}
        <p className="text-muted-foreground">
          Your answer: <MathText className="text-foreground" text={answerText(q, given) || "—"} />
        </p>
        {earned != null && !right && correct && (
          <p className="text-muted-foreground">
            Correct: <MathText className="text-emerald-700 dark:text-emerald-400" text={correct} />
          </p>
        )}
      </CardContent>
    </Card>
  );
}
