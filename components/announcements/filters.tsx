"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppSelect, type Option } from "@/components/common/app-select";
import { GROUPS, GROUP_LABEL, NO_FILTERS, anyFilter, type AnnouncementFilters, type Group } from "@/lib/announcements";
import { cn } from "@/lib/utils";

const ANY = "any";

/**
 * Search and filters over a list of announcements (spec section 41.4): who
 * sent it, who it is for, sent or waiting, and between which days. Audience
 * and status show only to people who manage announcements.
 */
export function AnnouncementFilterBar({ filters, onChange, senders, manager }: { filters: AnnouncementFilters; onChange: (f: AnnouncementFilters) => void; senders: Option[]; manager: boolean }) {
  const [words, setWords] = useState(filters.search);
  // The list is asked once typing pauses.
  useEffect(() => {
    if (words === filters.search) return;
    const t = setTimeout(() => onChange({ ...filters, search: words }), 300);
    return () => clearTimeout(t);
  }, [words, filters, onChange]);
  const set = (patch: Partial<AnnouncementFilters>) => onChange({ ...filters, search: words, ...patch });
  return (
    <div className={cn("grid grid-cols-2 gap-3", manager ? "lg:grid-cols-5" : "lg:grid-cols-3")}>
      <div className="relative col-span-full">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" value={words} maxLength={100} onChange={(e) => setWords(e.target.value)} placeholder="Search announcements" aria-label="Search announcements" />
      </div>
      <Box label="Sent by">
        <AppSelect aria-label="Sent by" value={filters.from || ANY} onChange={(v) => set({ from: v === ANY ? "" : v })} options={[{ value: ANY, label: "Anyone" }, ...senders]} />
      </Box>
      {manager && (
        <>
          <Box label="For">
            <AppSelect aria-label="For" value={filters.to || ANY} onChange={(v) => set({ to: v === ANY ? "" : (v as Group) })} options={[{ value: ANY, label: "Any audience" }, ...GROUPS.map((g) => ({ value: g, label: GROUP_LABEL[g] }))]} />
          </Box>
          <Box label="Status">
            <AppSelect
              aria-label="Status"
             
              value={filters.status || ANY}
              onChange={(v) => set({ status: v === ANY ? "" : (v as "sent") })}
              options={[
                { value: ANY, label: "Any status" },
                { value: "sent", label: "Sent" },
                { value: "scheduled", label: "Scheduled" },
                { value: "failed", label: "Not sent" },
              ]}
            />
          </Box>
        </>
      )}
      <Box label="From day" htmlFor="an-since">
        <Input id="an-since" type="date" value={filters.since} max={filters.until || undefined} onChange={(e) => set({ since: e.target.value })} />
      </Box>
      <Box label="To day" htmlFor="an-until">
        <Input id="an-until" type="date" value={filters.until} min={filters.since || undefined} onChange={(e) => set({ until: e.target.value })} />
      </Box>
      {(anyFilter(filters) || words !== "") && (
        <Button
          type="button"
          variant="ghost"
          className="col-span-full justify-self-start"
          onClick={() => {
            setWords("");
            onChange(NO_FILTERS);
          }}
        >
          <X /> Clear filters
        </Button>
      )}
    </div>
  );
}

function Box({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
