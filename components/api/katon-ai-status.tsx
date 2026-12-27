"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { PageLoading } from "@/components/api/load-state";
import { api, unwrap } from "@/lib/api/client";
import { retryUnlessRefused } from "@/lib/api/workspace";
import { errorText } from "@/lib/errors";
import { fmtAgo } from "@/lib/helpers";
import { loadState } from "@/lib/sources/load";
import { modelName } from "@/lib/tutor/model-name";

const KEY = ["platform", "ai-tutor"] as const;

/** Which AI model answers Katon AI Tutor, and what it may answer from (Platform Settings, spec section 30.3). The key and models are set on the server. */
export function KatonAiStatus() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => (await unwrap(api.GET("/v1/platform/ai-tutor"))).data,
    retry: retryUnlessRefused,
  });
  const allow = useMutation({
    mutationFn: async (on: boolean) => unwrap(api.PATCH("/v1/platform/settings", { body: { tutor_general_knowledge: on } })),
    onSuccess: (_, on) => {
      client.setQueryData<typeof query.data>(KEY, (old) => old && { ...old, general_knowledge: on });
      toast.success("Settings saved");
    },
    onError: (e) => toast.error(errorText(e, "That didn't work. Try again.")),
  });
  const state = loadState(true, query);
  const ai = query.data;
  const simple = ai ? ai.recent.replies - ai.recent.by_ai : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4" /> Katon AI
          {ai && <Badge variant={ai.connected ? "secondary" : "outline"}>{ai.connected ? "Connected" : "Not connected"}</Badge>}
        </CardTitle>
        <CardDescription>The AI model behind Katon AI Tutor. Students only see the name Katon AI Tutor.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {state.pending || state.error || !ai ? (
          <PageLoading state={state} />
        ) : (
          <>
            {!ai.connected && <p className="text-sm">No API key is set on the server, so the tutor gives simple answers from the lessons.</p>}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <Item label="Main model">{ai.model ? <span data-no-translate>{modelName(ai.model)}</span> : "None"}</Item>
              <Item label="Backup models">{ai.backup_models.length ? <span data-no-translate>{ai.backup_models.map(modelName).join(", ")}</span> : "None"}</Item>
              <Item label="Latest reply">
                {ai.last_reply ? (
                  <>
                    {ai.last_reply.model ? <span data-no-translate>{modelName(ai.last_reply.model)}</span> : <span>Simple answer, no AI</span>}
                    {ai.last_reply.at && <span className="block text-xs text-muted-foreground">{fmtAgo(ai.last_reply.at)}</span>}
                  </>
                ) : (
                  "No replies yet"
                )}
              </Item>
              {ai.recent.replies > 0 && <Item label="Recent replies">{`${ai.recent.by_ai} of the last ${ai.recent.replies} were written by AI`}</Item>}
            </dl>
            {ai.connected && simple > 0 && <p className="text-xs text-muted-foreground">The other replies were simple answers from the lessons, used when the AI isn&apos;t connected or fails. If that keeps happening, check the credit and the key on OpenRouter.</p>}
            <label className="flex items-center justify-between gap-4 border-t pt-4">
              <span>
                <span className="block text-sm font-medium">Use general subject knowledge</span>
                <span className="text-xs text-muted-foreground">When no lesson covers a question in the subject, the tutor explains it anyway. Off: it explains only what the lessons cover. Other subjects are never answered, and open work gets hints only.</span>
              </span>
              <Switch checked={allow.isPending ? allow.variables : ai.general_knowledge} disabled={allow.isPending} onCheckedChange={(v) => allow.mutate(v)} />
            </label>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
