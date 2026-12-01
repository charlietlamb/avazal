import { useQuery } from "@tanstack/react-query";
import type { SourceNames } from "@/triggers/run-source";
import { authorOf } from "@/triggers/senders";
import { runEntries } from "@/triggers/trigger-runs";
import {
  triggerRunsQuery,
  triggerSkipsQuery,
} from "@/triggers/triggers-queries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";
import { useTriggerFields } from "@/triggers/use-trigger-meta";

export function useRunEntries() {
  const runs = useQuery(triggerRunsQuery());
  const skips = useQuery(triggerSkipsQuery());
  return {
    entries: runEntries(runs.data ?? [], skips.data ?? []),
    query: runs,
  };
}

export function useSourceNames({ ownerOf }: TriggerMeta): SourceNames {
  const { names, people } = useTriggerFields("personal");
  return {
    author: (run) => authorOf(run.source, people)?.name ?? null,
    channel: names.channel,
    person: (userId) => ownerOf(userId)?.name || null,
  };
}
