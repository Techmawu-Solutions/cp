"use client";

import { useState } from "react";
import { Loader2, Mail, Megaphone, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { AnnouncementComposer, CheckList, GroupChecks, toggle } from "@/components/announcements/composer";
import { AnnouncementFilterBar } from "@/components/announcements/filters";
import { AnnouncementStatus, GroupNames } from "@/components/announcements/labels";
import { PageLoading } from "@/components/api/load-state";
import { AppSelect } from "@/components/common/app-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { RichText } from "@/components/common/rich-text";
import { UserAvatar } from "@/components/common/user-avatar";
import { Field } from "@/components/forms/field";
import { Pager } from "@/components/messages/history";
import { EVERY_SCHOOL, NO_FILTERS, anyFilter, platformAudienceProblem, type AnnouncementFilters, type PlatformAudience, type SchoolKind } from "@/lib/announcements";
import { useSettled } from "@/lib/api/audit-logs";
import { usePlatformAnnouncements, usePlatformChoices, usePlatformReach, useSchoolSearch, type AnnouncementCountry, type PlatformAnnouncementRow } from "@/lib/api/platform-announcements";
import { errorText } from "@/lib/errors";
import { fmtDateTime } from "@/lib/helpers";
import { CATEGORY_SHORT, OWNERSHIP_LABEL } from "@/lib/school-meta";
import { loadState } from "@/lib/sources/load";
import { cn } from "@/lib/utils";

const kindLabel = (k: SchoolKind) => (k === "Vacation Classes" ? k : CATEGORY_SHORT[k]);

/** The Super Administrator's Announcements page: those sent and waiting, and writing a new one. */
export function PlatformAnnouncements() {
  const [filters, setFilters] = useState<AnnouncementFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [writing, setWriting] = useState(false);
  const [doomed, setDoomed] = useState<PlatformAnnouncementRow | null>(null);
  const src = usePlatformAnnouncements(filters, page);
  const state = loadState(true, src.query);
  if (writing) return <Compose send={src.send} onDone={() => setWriting(false)} />;
  if (state.pending || state.error) return <PageLoading state={state} />;
  const { data: rows, meta } = src.query.data!;
  return (
    <div className="space-y-4">
      <Button onClick={() => setWriting(true)}>
        <Plus /> New announcement
      </Button>
      <AnnouncementFilterBar
        filters={filters}
        onChange={(f) => {
          setFilters(f);
          setPage(1);
        }}
        senders={meta.senders.map((s) => ({ value: s.id, label: s.name }))}
        manager
      />
      {rows.length === 0 ? (
        anyFilter(filters) ? (
          <EmptyState icon={Search} title="No announcements match" description="Change or clear the filters to see more." />
        ) : (
          <EmptyState icon={Megaphone} title="No announcements yet" description="Tell many schools something at once. It appears in people's bells and on their Announcements page." />
        )
      ) : (
        <div className={cn("space-y-3", src.query.isPlaceholderData && "opacity-60")}>
          {rows.map((a) => (
            <Row key={a.id} a={a} onDelete={() => setDoomed(a)} />
          ))}
        </div>
      )}
      <Pager page={meta.page} pages={Math.ceil(meta.total / meta.per_page)} onPage={setPage} />
      <ConfirmDialog
        open={!!doomed}
        onOpenChange={(o) => !o && setDoomed(null)}
        title={doomed?.status === "scheduled" ? "Stop this announcement?" : "Take this announcement down?"}
        description={doomed?.status === "scheduled" ? "It is deleted and nobody gets it." : "It disappears from everyone's list. Notifications already sent stay in their bells."}
        confirmLabel={doomed?.status === "scheduled" ? "Stop it" : "Take down"}
        destructive
        onConfirm={() => {
          if (!doomed) return;
          src.remove(doomed.id).then(
            () => toast.success("Announcement taken down"),
            (e) => toast.error(errorText(e, "The announcement couldn't be taken down.")),
          );
        }}
      />
    </div>
  );
}

function Row({ a, onDelete }: { a: PlatformAnnouncementRow; onDelete: () => void }) {
  return (
    <Card>
      <CardContent className="flex gap-3">
        <UserAvatar name={a.author.name} color={a.author.avatar_color} size="sm" className="mt-0.5" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium break-words" data-no-translate>
              {a.title}
            </p>
            <AnnouncementStatus status={a.status} at={a.at} sending={a.sending} />
          </div>
          <div className="text-sm text-muted-foreground" data-no-translate>
            <RichText text={a.body} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <GroupNames to={a.to} />
            {a.places.length === 0 && <Badge variant="outline">Every country</Badge>}
            {a.places.slice(0, 5).map((p) => (
              <Badge key={p} variant="outline" data-no-translate>
                {p}
              </Badge>
            ))}
            {a.places.length > 5 && <Badge variant="outline">{`${a.places.length - 5} more`}</Badge>}
            {a.kinds.map((k) => (
              <Badge key={k} variant="outline">
                {kindLabel(k)}
              </Badge>
            ))}
            {a.ownership && <Badge variant="outline">{OWNERSHIP_LABEL[a.ownership]}</Badge>}
            {a.email && (
              <Badge variant="outline">
                <Mail /> Email too
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            <span data-no-translate>{a.author.name}</span> · <span data-no-translate>{fmtDateTime(a.at)}</span>
            {a.status === "sent" && (
              <>
                {" · "}
                <span>{a.people === 1 ? "1 person told" : `${a.people} people told`}</span>
                {" · "}
                <span>{a.schools === 1 ? "1 school" : `${a.schools} schools`}</span>
              </>
            )}
            {a.status === "failed" && (
              <>
                {" · "}
                <span>No school matched at that time</span>
              </>
            )}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label="Take down" title="Take down">
          <Trash2 />
        </Button>
      </CardContent>
    </Card>
  );
}

function Compose({ send, onDone }: { send: ReturnType<typeof usePlatformAnnouncements>["send"]; onDone: () => void }) {
  const [audience, setAudience] = useState<PlatformAudience>(EVERY_SCHOOL);
  const choices = usePlatformChoices();
  const reach = usePlatformReach(audience);
  const state = loadState(true, choices);
  if (state.pending || state.error) return <PageLoading state={state} />;
  const set = (patch: Partial<PlatformAudience>) => setAudience({ ...audience, ...patch });
  return (
    <AnnouncementComposer problem={platformAudienceProblem(audience)} reach={reach} onSend={(a) => send(a, audience)} onDone={onDone}>
      <Field label="People">
        <GroupChecks value={audience.to} onChange={(to) => set({ to })} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={audience.pick ? "outline" : "secondary"} aria-pressed={!audience.pick} onClick={() => set({ pick: false })}>
          By place and kind of school
        </Button>
        <Button type="button" variant={audience.pick ? "secondary" : "outline"} aria-pressed={audience.pick} onClick={() => set({ pick: true })}>
          Schools I choose
        </Button>
      </div>
      {audience.pick ? <SchoolPicker chosen={audience.schools} onChange={(schools) => set({ schools })} /> : <Places countries={choices.data!.countries} kinds={choices.data!.kinds} audience={audience} set={set} />}
    </AnnouncementComposer>
  );
}

/** Country, then region, then district: the next list opens once one place is chosen in the one before. */
function Places({ countries, kinds, audience: a, set }: { countries: AnnouncementCountry[]; kinds: SchoolKind[]; audience: PlatformAudience; set: (patch: Partial<PlatformAudience>) => void }) {
  const country = countries.length === 1 ? countries[0] : a.countryIds.length === 1 ? countries.find((c) => c.id === a.countryIds[0]) : undefined;
  const region = a.regionIds.length === 1 ? country?.regions.find((r) => r.id === a.regionIds[0]) : undefined;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {countries.length > 1 && (
          <Field label="Countries" hint={a.countryIds.length === 0 ? "None ticked means every country." : a.countryIds.length > 1 ? "Tick only one to choose regions in it." : undefined}>
            <CheckList label="Countries" items={countries} value={a.countryIds} onChange={(countryIds) => set({ countryIds, regionIds: [], districtIds: [] })} translate />
          </Field>
        )}
        {country && (
          <Field label="Regions" hint={a.regionIds.length === 0 ? "None ticked means every region." : a.regionIds.length > 1 ? "Tick only one to choose districts in it." : undefined}>
            <CheckList label="Regions" items={country.regions} value={a.regionIds} onChange={(regionIds) => set({ regionIds, districtIds: [] })} />
          </Field>
        )}
        {region && (
          <Field label="Districts" hint={a.districtIds.length === 0 ? "None ticked means every district." : undefined}>
            <CheckList label="Districts" items={region.districts} value={a.districtIds} onChange={(districtIds) => set({ districtIds })} />
          </Field>
        )}
      </div>
      <Field label="Kinds of school" hint={a.kinds.length === 0 ? "None ticked means every kind." : undefined}>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {kinds.map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <Checkbox checked={a.kinds.includes(k)} onCheckedChange={() => set({ kinds: toggle(a.kinds, k) })} /> {kindLabel(k)}
            </label>
          ))}
        </div>
      </Field>
      <Field label="Ownership">
        <AppSelect
          aria-label="Ownership"
          className="max-w-64"
          value={a.ownership ?? "any"}
          onChange={(v) => set({ ownership: v === "public" || v === "private" ? v : null })}
          options={[
            { value: "any", label: "Public and private" },
            { value: "public", label: "Public" },
            { value: "private", label: "Private" },
          ]}
        />
      </Field>
    </>
  );
}

function SchoolPicker({ chosen, onChange }: { chosen: { id: string; name: string }[]; onChange: (schools: { id: string; name: string }[]) => void }) {
  const [words, setWords] = useState("");
  const settled = useSettled(words.trim());
  const found = useSchoolSearch(settled);
  const shown = (found.data ?? []).filter((s) => !chosen.some((c) => c.id === s.id));
  return (
    <div className="space-y-2">
      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((c) => (
            <Badge key={c.id} variant="secondary" className="gap-1 pr-1">
              <span data-no-translate>{c.name}</span>
              <button type="button" aria-label={`Remove ${c.name}`} className="rounded-full p-0.5 hover:bg-background" onClick={() => onChange(chosen.filter((x) => x.id !== c.id))}>
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-8" value={words} maxLength={100} onChange={(e) => setWords(e.target.value)} placeholder="Search schools by name" aria-label="Search schools by name" />
        {found.isFetching && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      {settled.length > 1 && (
        <div className="max-h-56 overflow-y-auto rounded-lg border">
          {shown.length === 0 && !found.isFetching && <p className="p-3 text-sm text-muted-foreground">No school found.</p>}
          {shown.map((s) => (
            <button key={s.id} type="button" className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted/50" onClick={() => onChange([...chosen, { id: s.id, name: s.name }])}>
              <span className="min-w-0 flex-1 truncate" data-no-translate>
                {s.name}
              </span>
              <span className="text-xs text-muted-foreground" data-no-translate>
                {s.place}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
