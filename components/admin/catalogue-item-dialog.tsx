"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppSelect } from "@/components/common/app-select";
import { Field } from "@/components/forms/field";
import { catalogueCode } from "@/lib/catalogue-code";
import { CATEGORY_LABEL, SCHOOL_CATEGORIES, sortCategories } from "@/lib/school-meta";
import { codesInUse, type CatalogueEntry, type EntryDraft, type PlatformCatalogue } from "@/lib/sources/platform-catalogue";
import { useRun } from "@/lib/use-run";

/** Adds one programme or subject to a country's catalogue, or edits it (spec section 17.1). The code follows the name until someone types their own. */
export function CatalogueItemDialog({ kind, catalogue, value, onClose }: { kind: "programme" | "subject"; catalogue: PlatformCatalogue; value: CatalogueEntry | "new" | null; onClose: () => void }) {
  // Codes and names are unique within one country's catalogue.
  const { programmes } = catalogue;
  const all = kind === "programme" ? programmes : catalogue.subjects;
  const [busy, run] = useRun();
  const [draft, setDraft] = useState<EntryDraft>({ name: "", code: "", description: "", active: true, category: "elective", programmeCodes: [], schoolCategories: [] });
  const [loaded, setLoaded] = useState<string | null>(null);
  const key = value === "new" ? "new" : value?.id ?? null;
  if (key !== loaded) {
    setLoaded(key);
    const v = value && value !== "new" ? value : null;
    setDraft({ name: v?.name ?? "", code: v?.code ?? "", description: v?.description ?? "", active: v?.active ?? true, category: v?.category ?? "elective", programmeCodes: v?.programmeCodes ?? [], schoolCategories: v?.schoolCategories ?? [] });
  }
  const id = value && value !== "new" ? value.id : null;
  const made = !id && !draft.code && draft.name.trim().length >= 2 ? catalogueCode(draft.name, codesInUse(programmes, catalogue.subjects)) : "";
  const dupe = all.some((x) => x.id !== id && (x.code.toUpperCase() === draft.code.trim().toUpperCase() || x.name.toLowerCase() === draft.name.trim().toLowerCase()));
  const valid = draft.name.trim().length >= 2 && (made !== "" || draft.code.trim().length >= 2) && !dupe;

  return (
    <Dialog open={value !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{value === "new" ? `Add ${kind}` : `Edit ${kind}`}</DialogTitle>
          <DialogDescription>{id ? "Changes to the name apply to new selections; schools that already offer it keep their record." : "It joins this country's catalogue. Its schools can then choose it."}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
          <Field label="Name" htmlFor="ci-n" required>
            <Input id="ci-n" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field label="Code" htmlFor="ci-c" required={!!id}>
            <Input id="ci-c" value={draft.code || made} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} maxLength={8} />
          </Field>
          {!id && <p className="text-xs text-muted-foreground sm:col-span-2">The code is made from the name and is never one already in use. You can type your own.</p>}
          {dupe && <p className="text-xs text-destructive sm:col-span-2">Another {kind} already uses this name or code.</p>}
          <Field label="Description" htmlFor="ci-d" className="sm:col-span-2">
            <Textarea id="ci-d" rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
          {kind === "subject" && (
            <>
              <Field label="Category">
                <AppSelect value={draft.category} onChange={(v) => setDraft({ ...draft, category: v as "core" | "elective" })} options={[{ value: "core", label: "Core" }, { value: "elective", label: "Elective" }]} />
              </Field>
              <div className="sm:col-span-2">
                <p className="text-sm font-medium">Taught at</p>
                <p className="mb-1.5 text-xs text-muted-foreground">Leave all of them unticked for every kind of school.</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {SCHOOL_CATEGORIES.map((c) => (
                    <label key={c} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={draft.schoolCategories.includes(c)} onCheckedChange={(on) => setDraft({ ...draft, schoolCategories: on ? sortCategories([...draft.schoolCategories, c]) : draft.schoolCategories.filter((x) => x !== c) })} />
                      {CATEGORY_LABEL[c]}
                    </label>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-sm font-medium">Usually offered in</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {programmes.map((p) => (
                    <label key={p.code} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={draft.programmeCodes.includes(p.code)} onCheckedChange={(c) => setDraft({ ...draft, programmeCodes: c ? [...draft.programmeCodes, p.code] : draft.programmeCodes.filter((x) => x !== p.code) })} />
                      {p.name}
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}
          <label className="flex items-center justify-between gap-3 text-sm sm:col-span-2">
            Available for schools to select
            <Switch checked={draft.active} onCheckedChange={(v) => setDraft({ ...draft, active: v })} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid || busy}
            onClick={() =>
              run(async () => {
                const entry = { ...draft, name: draft.name.trim(), code: draft.code.trim().toUpperCase(), description: draft.description.trim() };
                await catalogue.save(kind, id, entry);
                toast.success(`${entry.name} saved`);
                onClose();
              })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
