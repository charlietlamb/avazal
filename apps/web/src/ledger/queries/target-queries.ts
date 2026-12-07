import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { Target } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";
import { sourceKeys } from "@/ledger/queries/source-queries";

export const targetKeys = {
  source: (sourceId: string) =>
    [...sourceKeys.all, "targets", sourceId] as const,
  list: (sourceId: string, organization = false) =>
    [...targetKeys.source(sourceId), { organization }] as const,
};

const viaOf = (organization: boolean) =>
  organization ? { organization } : {};

async function listTargets(sourceId: string, organization: boolean) {
  const items: Target[] = [];
  let cursor: string | undefined;
  do {
    const page = await ledger("targets.list", {
      sourceId,
      cursor,
      ...viaOf(organization),
    });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return items;
}

export const targetsOptions = (sourceId: string, organization = false) =>
  queryOptions({
    queryKey: targetKeys.list(sourceId, organization),
    queryFn: () => listTargets(sourceId, organization),
  });

export const setTargetsMutation = (sourceId: string, organization = false) =>
  mutationOptions({
    mutationKey: [...targetKeys.list(sourceId, organization), "set"],
    mutationFn: (ids: readonly string[]) =>
      ledger("targets.set", { sourceId, ids, ...viaOf(organization) }),
  });
