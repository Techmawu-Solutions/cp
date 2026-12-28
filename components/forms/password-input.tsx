"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A password box with a button to show or hide what was typed. Use it for
 * every password field. `show` and `onShow` are only needed when two boxes
 * should show and hide together.
 */
export function PasswordInput({
  className,
  show,
  onShow,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type" | "numeric" | "inputMode"> & { show?: boolean; onShow?: (show: boolean) => void }) {
  const [own, setOwn] = useState(false);
  const shown = show ?? own;
  return (
    <div className="relative">
      <Input autoCapitalize="none" spellCheck={false} {...props} type={shown ? "text" : "password"} className={cn("pr-10", className)} />
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => (onShow ?? setOwn)(!shown)}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        aria-label={shown ? "Hide password" : "Show password"}
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
