"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { Field } from "@/components/forms/field";
import { FIELD } from "@/components/messages/labels";
import { errorText } from "@/lib/errors";
import { unknownField, type MessageOptions, type MessageTemplate } from "@/lib/message-center";
import { useMessageActions } from "@/lib/sources/message-center";

export function MessageTemplates({ options, onUse }: { options: MessageOptions; onUse: (t: MessageTemplate) => void }) {
  const actions = useMessageActions();
  const [edited, setEdited] = useState<{ id: string | null; name: string; subject: string; body: string } | null>(null);
  const [removing, setRemoving] = useState<MessageTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const wrong = edited ? unknownField(`${edited.subject} ${edited.body}`, options.fields) : null;

  const save = async () => {
    if (!edited) return;
    setBusy(true);
    try {
      const name = edited.name.trim();
      await actions.saveTemplate({ name, subject: edited.subject.trim() || null, body: edited.body.trim() });
      // The name is what a template is kept under: a renamed one leaves its old self behind.
      const before = options.templates.find((t) => t.id === edited.id);
      if (before && before.name !== name) await actions.deleteTemplate(before.id);
      setEdited(null);
      toast.success("Template saved.");
    } catch (e) {
      toast.error(errorText(e, "The template couldn't be saved. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-4">
        <Button onClick={() => setEdited({ id: null, name: "", subject: "", body: "" })}>
          <Plus className="size-4" /> New template
        </Button>
      </div>
      {options.templates.length === 0 ? (
        <EmptyState title="No templates yet" description="Save messages you send often, such as fee reminders or meeting notices." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {options.templates.map((t) => (
            <Card key={t.id}>
              <CardHeader>
                <CardTitle data-no-translate>{t.name}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="line-clamp-5 text-sm whitespace-pre-wrap text-muted-foreground" data-no-translate>
                  {t.body}
                </p>
              </CardContent>
              <CardFooter className="gap-2">
                <Button size="sm" onClick={() => onUse(t)}>
                  Use
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Edit template" onClick={() => setEdited({ id: t.id, name: t.name, subject: t.subject ?? "", body: t.body })}>
                  <Pencil className="size-4" />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Delete template" onClick={() => setRemoving(t)}>
                  <Trash2 className="size-4" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={!!edited} onOpenChange={(o) => !o && setEdited(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edited?.id ? "Edit template" : "New template"}</DialogTitle>
            <DialogDescription>Saving under a name you already use replaces that template.</DialogDescription>
          </DialogHeader>
          {edited && (
            <div className="space-y-4">
              <Field label="Template name" htmlFor="template-name" required>
                <Input id="template-name" maxLength={80} value={edited.name} onChange={(e) => setEdited({ ...edited, name: e.target.value })} />
              </Field>
              <Field label="Email subject" htmlFor="template-subject">
                <Input id="template-subject" maxLength={150} value={edited.subject} onChange={(e) => setEdited({ ...edited, subject: e.target.value })} />
              </Field>
              <Field label="Message" htmlFor="template-body" required error={wrong ? `{${wrong}} can't be filled in. Pick fields from the buttons below.` : undefined}>
                <Textarea id="template-body" rows={6} maxLength={2000} value={edited.body} onChange={(e) => setEdited({ ...edited, body: e.target.value })} />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {options.fields.map((f) => (
                  <Button key={f} type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setEdited({ ...edited, body: `${edited.body}{${f}}` })}>
                    {FIELD[f] ?? f}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdited(null)}>
              Close
            </Button>
            <Button disabled={busy || !edited?.name.trim() || !edited.body.trim() || !!wrong} onClick={() => void save()}>
              Save template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Delete this template?"
        description="Messages already sent with it stay as they are."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (removing) actions.deleteTemplate(removing.id).catch((e: unknown) => toast.error(errorText(e, "The template couldn't be deleted. Try again.")));
        }}
      />
    </>
  );
}
