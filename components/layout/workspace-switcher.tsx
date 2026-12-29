"use client";

import { useRouter } from "next/navigation";
import { Check, Sun } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { SchoolLogo } from "@/components/common/user-avatar";
import { useUi } from "@/lib/ui-store";
import { chooseWorkspace } from "@/lib/workspace-choice";
import { vacationLabel } from "@/lib/vacation";
import { PORTAL_HOME, useCurrentUser, useTenant } from "@/lib/session";
import { cn } from "@/lib/utils";

/**
 * Workspace switcher in the profile menu, directly under the person's name, for
 * users who belong to more than one workspace (spec section 49.1.1) — e.g. a
 * school and Vacation Classes. Renders nothing for everyone else.
 */
export function WorkspaceMenuItems() {
  const me = useCurrentUser();
  const { school, workspaces } = useTenant();
  const router = useRouter();
  if (!me || !school || workspaces.length < 2) return null;
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
        {workspaces.map((w) => {
          const name = w.kind === "vacation" ? vacationLabel(w) : w.name;
          const current = w.id === school.id;
          return (
            <DropdownMenuItem
              key={w.id}
              aria-current={current || undefined}
              className={cn(current && "font-medium")}
              onClick={() => {
                if (current) return;
                const home = PORTAL_HOME[me.portal];
                // The page on screen belongs to the other workspace, so it goes first.
                useUi.getState().setNavigatingTo(home);
                chooseWorkspace(w.id === me.user.schoolId ? null : w.id);
                router.push(home);
                toast.message(`Switched to ${name}`);
              }}
            >
              {w.kind === "vacation" ? <Sun className="size-4 text-primary" /> : <SchoolLogo name={w.name} color={w.logoColor} src={w.logoUrl} size="sm" className="size-5 shrink-0 text-[9px] text-white!" />}
              <span className="min-w-0 flex-1 break-words" title={name}>{name}</span>
              {current && <Check className="size-4" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
    </>
  );
}
