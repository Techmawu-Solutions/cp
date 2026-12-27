import type { ComponentProps } from "react";
import { MathText, hasMath } from "@/components/common/math-text";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/*
 * Text fields of the question editor (spec section 36.1). Maths in them is
 * drawn, as students see it, until the teacher clicks in; then the LaTeX
 * shows to be changed. The drawn text lies over the field, which grows to fit
 * it, and clicks go through to the field.
 */

const drawn = "pointer-events-none px-2.5 text-base break-words whitespace-pre-wrap [grid-area:1/1] group-focus-within/maths:invisible md:text-sm";
const under = "[grid-area:1/1] not-focus:text-transparent";

export function MathInput({ className, value, ...props }: Omit<ComponentProps<typeof Input>, "value"> & { value: string }) {
  const maths = hasMath(value);
  return (
    <span className={cn("group/maths grid w-full min-w-0", className)}>
      <Input {...props} value={value} className={cn("h-full min-h-8", maths && under)} />
      {maths && (
        <span aria-hidden data-no-translate className={cn(drawn, "self-center py-1.5")}>
          <MathText text={value} />
        </span>
      )}
    </span>
  );
}

export function MathTextarea({ className, value, ...props }: Omit<ComponentProps<typeof Textarea>, "value"> & { value: string }) {
  const maths = hasMath(value);
  return (
    <div className="group/maths grid w-full min-w-0">
      <Textarea {...props} value={value} className={cn(className, maths && under)} />
      {maths && (
        <div aria-hidden data-no-translate className={cn(drawn, "py-2")}>
          <MathText text={value} />
        </div>
      )}
    </div>
  );
}
