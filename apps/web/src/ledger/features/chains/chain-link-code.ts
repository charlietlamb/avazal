import type { EventView } from "@/ledger/api/contract/event";
import { shortSha } from "@/ledger/features/chains/chain-facts";
import { dataOf, textOf } from "@/ledger/features/chains/chain-link-key";
import { checkItems } from "@/ledger/features/timeline/check-list";
import {
  CHECK_STATE,
  checkedSha,
  isCheck,
} from "@/ledger/features/timeline/check-outcome";

export const failingChecks = (events: readonly EventView[]) => {
  const latest = events.findLast(isCheck);
  if (!latest) {
    return;
  }
  const sha = checkedSha(latest);
  const failed = checkItems(
    events.filter((event) => isCheck(event) && checkedSha(event) === sha)
  ).filter(({ outcome }) => outcome === "failed").length;
  return failed > 0
    ? { state: CHECK_STATE.failed, detail: `${failed} failed` }
    : undefined;
};

export const commitLink = (events: readonly EventView[]) => ({
  label: shortSha(dataOf(events, "sha")) ?? "",
  detail: textOf(dataOf(events, "branch")),
  mono: true,
  ...failingChecks(events),
});
