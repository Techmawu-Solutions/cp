"use client";

import { Input } from "@/components/ui/input";
import { normaliseCode, typedCode } from "@/lib/activation";
import { cn } from "@/lib/utils";

/** A code from a slip (ABCD-2345). The dash appears by itself after the fourth character. */
export function CodeInput({ value, onChange, className, ...props }: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & { value: string; onChange: (code: string) => void }) {
  return (
    <Input
      autoCapitalize="characters"
      spellCheck={false}
      placeholder="ABCD-2345"
      {...props}
      className={cn("tabular-nums tracking-wider uppercase placeholder:normal-case", className)}
      value={value}
      onChange={(e) => {
        const el = e.target;
        const caret = el.selectionStart ?? el.value.length;
        // A correction in the middle keeps the cursor where it was; React would send it to the end.
        if (caret < el.value.length) {
          const typed = normaliseCode(el.value.slice(0, caret)).length;
          const at = typed > 4 ? typed + 1 : typed;
          requestAnimationFrame(() => el.setSelectionRange(at, at));
        }
        onChange(typedCode(el.value, value));
      }}
    />
  );
}
