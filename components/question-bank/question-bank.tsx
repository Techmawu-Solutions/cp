"use client";

import { useDeferredValue, useState } from "react";
import { FileUp, MoreHorizontal, Pencil, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageLoading } from "@/components/api/load-state";
import { AddQuestionMenu, QuestionEditor, tidyQuestion } from "@/components/assessment/question-editor";
import { QuestionImportDialog } from "@/components/assessment/question-import-dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Field } from "@/components/forms/field";
import { BankFilters, BankPages } from "@/components/question-bank/bank-filters";
import { BankRowItem } from "@/components/question-bank/bank-row";
import { BankDetailsFields, NEW_DETAILS, SaveToBankDialog, toastSaved } from "@/components/question-bank/save-to-bank";
import { DIFFICULTIES, type BankDetails, type BankFilter } from "@/lib/question-bank";
import { questionProblems } from "@/lib/questions";
import { useCurrentUser } from "@/lib/session";
import { useBankChanges, useBankList, useBankSummary, type BankRow } from "@/lib/sources/question-bank";
import { useRun } from "@/lib/use-run";
import type { ID, Question } from "@/lib/types";

type Editing = { question: Question; row?: BankRow };

/** The Question Bank page (spec section 37.3), for teachers and for school staff. */
export function QuestionBank({ description }: { description: string }) {
  const me = useCurrentUser();
  const summary = useBankSummary();
  const { change, remove } = useBankChanges();
  const [busy, run] = useRun();
  const [filter, setFilter] = useState<BankFilter>({});
  const [page, setPage] = useState(1);
  const list = useBankList(useDeferredValue(filter), page);
  const [chosen, setChosen] = useState<Set<ID>>(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [imported, setImported] = useState<Question[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<ID[] | null>(null);
  const [topicFor, setTopicFor] = useState<ID[] | null>(null);
  const canAdd = !!me?.can("assessments.create");
  const canEdit = !!me?.can("assessments.update");
  const canDelete = !!me?.can("assessments.delete");
  const changeable = list.rows.filter((r) => r.canChange);
  // Only what's on the page can be ticked, so nothing out of sight is changed.
  const ticked = changeable.filter((r) => chosen.has(r.id)).map((r) => r.id);
  const show = (f: BankFilter) => (setFilter(f), setPage(1), setChosen(new Set()));
  const apply = (ids: ID[], patch: Partial<BankDetails>, done: string) => run(async () => (await change(ids, patch), toast.success(done), setChosen(new Set())));

  return (
    <>
      <PageHeader
        title="Question Bank"
        description={description}
        actions={
          canAdd && (
            <>
              <AddQuestionMenu onAdd={(question) => setEditing({ question })} />
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <FileUp /> Import questions
              </Button>
            </>
          )
        }
      />
      {summary.state.pending || summary.state.error ? (
        <PageLoading state={summary.state} />
      ) : (
        <div className="space-y-4">
          <BankFilters filter={filter} onChange={show} summary={summary} />
          <label className="flex w-fit items-center gap-2 text-sm">
            <Switch checked={!!filter.mine} onCheckedChange={(on) => show({ ...filter, mine: on })} /> Only my questions
          </label>
          {list.state.pending || list.state.error ? (
            <PageLoading state={list.state} />
          ) : list.rows.length === 0 ? (
            summary.total === 0 ? (
              <EmptyState title="No questions in the bank yet" description="Add or import questions here, or save them from an assessment. They stay from one session to the next." />
            ) : (
              <EmptyState title="No questions match" description="Change the filters to see more." />
            )
          ) : (
            <Card className="gap-0 py-0">
              <div className="flex min-h-12 flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
                <Checkbox checked={changeable.length > 0 && ticked.length === changeable.length} disabled={changeable.length === 0} onCheckedChange={(on) => setChosen(new Set(on ? changeable.map((r) => r.id) : []))} aria-label="Select all on this page" />
                {ticked.length === 0 ? (
                  <span className="text-muted-foreground">{list.total === 1 ? "1 question" : `${list.total} questions`}</span>
                ) : (
                  <>
                    <span className="mr-1 font-medium">{ticked.length} selected</span>
                    {canEdit && (
                      <>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void apply(ticked, { shared: true }, "Shared with other teachers of the subject")}>
                          <Users /> Share
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void apply(ticked, { shared: false }, "No longer shared")}>
                          <UserRound /> Stop sharing
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => setTopicFor(ticked)}>
                          Set topic
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button size="sm" variant="outline" disabled={busy} />}>Set difficulty</DropdownMenuTrigger>
                          <DropdownMenuContent>
                            {DIFFICULTIES.map((x) => (
                              <DropdownMenuItem key={x.value} onClick={() => void apply(ticked, { difficulty: x.value }, "Difficulty changed")}>
                                {x.label}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </>
                    )}
                    {canDelete && (
                      <Button size="sm" variant="outline" className="text-destructive" disabled={busy} onClick={() => setDeleting(ticked)}>
                        <Trash2 /> Delete
                      </Button>
                    )}
                  </>
                )}
              </div>
              <div className="divide-y">
                {list.rows.map((r) => (
                  <BankRowItem
                    key={r.id}
                    row={r}
                    checked={chosen.has(r.id)}
                    disabled={!r.canChange}
                    onCheck={(on) => setChosen((was) => new Set(on ? [...was, r.id] : [...was].filter((x) => x !== r.id)))}
                    menu={
                      r.canChange &&
                      (canEdit || canDelete) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label="Question actions" />}>
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            {canEdit && (
                              <>
                                <DropdownMenuItem onClick={() => setEditing({ question: r.question, row: r })}>
                                  <Pencil /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => void apply([r.id], { shared: !r.shared }, r.shared ? "No longer shared" : "Shared with other teachers of the subject")}>
                                  {r.shared ? <UserRound /> : <Users />} {r.shared ? "Stop sharing" : "Share"}
                                </DropdownMenuItem>
                              </>
                            )}
                            {canEdit && canDelete && <DropdownMenuSeparator />}
                            {canDelete && (
                              <DropdownMenuItem variant="destructive" onClick={() => setDeleting([r.id])}>
                                <Trash2 /> Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )
                    }
                  />
                ))}
              </div>
            </Card>
          )}
          <BankPages page={page} total={list.total} onPage={(p) => (setPage(p), setChosen(new Set()))} />
        </div>
      )}

      <QuestionImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={(qs) => setImported(qs)} />
      <SaveToBankDialog questions={imported} subjectId={undefined} onClose={() => setImported(null)} />
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-3xl">{editing && <QuestionForm key={editing.question.id} editing={editing} startSubject={filter.subjectId} onClose={() => setEditing(null)} />}</DialogContent>
      </Dialog>
      <TopicDialog ids={topicFor} onClose={() => setTopicFor(null)} onSave={(ids, topic) => apply(ids, { topic }, "Topic changed")} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting?.length === 1 ? "Delete this question?" : `Delete ${deleting?.length ?? 0} questions?`}
        description="They are removed from the bank for everyone. Assessments that use them keep their own copies."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          const ids = deleting ?? [];
          void run(async () => {
            await remove(ids);
            setChosen(new Set());
            // The last page may have just emptied.
            if (ids.length >= list.rows.length) setPage((p) => Math.max(1, p - 1));
            toast.success(ids.length === 1 ? "Question deleted" : `${ids.length} questions deleted`);
          });
        }}
      />
    </>
  );
}

/** One question alone: a new one for the bank, or one being changed. */
function QuestionForm({ editing, startSubject, onClose }: { editing: Editing; startSubject?: ID; onClose: () => void }) {
  const { row } = editing;
  const { subjects } = useBankSummary();
  const { add, update } = useBankChanges();
  const [busy, run] = useRun();
  const [q, setQ] = useState<Question>(editing.question);
  const [subjectId, setSubjectId] = useState<ID>(row ? (row.subjectId ?? "") : (startSubject ?? (subjects.length === 1 ? subjects[0]!.id : "")));
  const [details, setDetails] = useState<BankDetails>(row ? { topic: row.topic, level: row.level, difficulty: row.difficulty, shared: row.shared } : NEW_DETAILS);
  const save = () => {
    const problem = questionProblems(q)[0];
    if (problem) return toast.error(`The question ${problem}.`);
    void run(async () => {
      if (row) {
        await update(row, subjectId || null, details, tidyQuestion(q));
        toast.success("Question saved");
      } else toastSaved(await add(subjectId, details, [tidyQuestion(q)]));
      onClose();
    });
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{row ? "Edit question" : "New question"}</DialogTitle>
        <DialogDescription>{row ? "Assessments that already use this question don't change." : "The marks are what it starts with in an assessment. You can change them there."}</DialogDescription>
      </DialogHeader>
      <QuestionEditor q={q} onChange={(p) => setQ({ ...q, ...p })} />
      <BankDetailsFields subjectId={subjectId} onSubject={setSubjectId} keepSubject={row && !row.subjectId ? row.subjectName : undefined} details={details} onChange={setDetails} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy || (!row && !subjectId)} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  );
}

function TopicDialog({ ids, onClose, onSave }: { ids: ID[] | null; onClose: () => void; onSave: (ids: ID[], topic: string) => Promise<boolean> }) {
  const [topic, setTopic] = useState("");
  const close = () => (setTopic(""), onClose());
  return (
    <Dialog open={!!ids} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set topic</DialogTitle>
          <DialogDescription>{ids?.length === 1 ? "For the question you selected." : `For the ${ids?.length ?? 0} questions you selected.`}</DialogDescription>
        </DialogHeader>
        <Field label="Topic" htmlFor="topic-all" hint="Leave empty to remove the topic.">
          <Input id="topic-all" maxLength={120} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Networking" />
        </Field>
        <DialogFooter>
          <Button onClick={() => void onSave(ids ?? [], topic).then((ok) => ok && close())}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
