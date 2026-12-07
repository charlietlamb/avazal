import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { Target } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";
import { sourceKeys } from "@/ledger/queries/source-queries";

export const targetKeys = {
  list: (sourceId: string) => [...sourceKeys.all, "targets", sourceId] as const,
};

async function listTargets(sourceId: string) {
  const items: Target[] = [];
  let cursor: string | undefined;
  do {
    const page = await ledger("targets.list", { sourceId, cursor });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return items;
}

export const targetsOptions = (sourceId: string) =>
  queryOptions({
    queryKey: targetKeys.list(sourceId),
    queryFn: () => listTargets(sourceId),
  });

export const setTargetsMutation = (sourceId: string) =>
  mutationOptions({
    mutationKey: [...targetKeys.list(sourceId), "set"],
    mutationFn: (ids: readonly string[]) =>
      ledger("targets.set", { sourceId, ids }),
  });
