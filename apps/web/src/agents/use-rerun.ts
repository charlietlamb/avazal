import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { startRun } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

const firstPrompt = (transcript: Transcript) =>
  transcript.parts.find((part) => part._tag === "User")?.text ?? "";

export function useRerun({
  onStarted,
  run,
  transcript,
}: {
  readonly onStarted: (run: RunView) => void;
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const queryClient = useQueryClient();
  const prompt = firstPrompt(transcript);
  const mutation = useMutation({
    mutationFn: startRun,
    meta: INLINE_ERRORS,
    onSuccess: (started) => {
      queryClient
        .invalidateQueries({ queryKey: runKeys.list() })
        .catch(() => undefined);
      onStarted(started);
    },
  });
  const { connectionId } = run;
  return {
    available: connectionId !== null && prompt !== "",
    pending: mutation.isPending,
    prompt,
    rerun: () => {
      if (connectionId === null || prompt === "") {
        return;
      }
      mutation.mutate({
        connectionId,
        targetId: run.target?.id ?? null,
        prompt,
        source: run.source,
        bound: run.bound,
      });
    },
  };
}
