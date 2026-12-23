"use client";

import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { errorText } from "@/lib/errors";

/** Whether the public Vacation Classes page lists this batch's teachers (spec section 49.1.5). */
export function PublicTeachersSwitch({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (show: boolean) => Promise<void> }) {
  return (
    <Card className="mb-4 flex-row items-center gap-3 px-4 py-3">
      <Switch
        id="public-teachers"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(show) =>
          onChange(show)
            .then(() => toast.success(show ? "Teachers are shown on the Vacation Classes page" : "Teachers are hidden from the Vacation Classes page"))
            .catch((e: unknown) => toast.error(errorText(e, "That couldn't be saved")))
        }
      />
      <label htmlFor="public-teachers" className="text-sm">
        <span className="font-medium">Show teachers on the public page</span>
        <span className="block text-muted-foreground">Names, photos and subjects of this batch&apos;s teachers appear on the Vacation Classes page. Phone numbers and emails never do.</span>
      </label>
    </Card>
  );
}
