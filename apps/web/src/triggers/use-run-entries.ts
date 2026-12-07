import { useQuery } from "@tanstack/react-query";
import type { SourceNames } from "@/triggers/run-source";
import { authorOf } from "@/triggers/senders";
import { runEntries } from "@/triggers/trigger-runs";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { useTriggerQueries } from "@/triggers/triggers-queries";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";
import { useTriggerFields } from "@/triggers/use-trigger-meta";

export function useRunEntries() {
  const queries = useTriggerQueries();
  const { runWords } = useTriggersBackend();
  const runs = useQuery(queries.runs());
  const skips = useQuery(queries.skips());
  return {
    entries: runEntries(runs.data ?? [], skips.data ?? [], runWords),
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
