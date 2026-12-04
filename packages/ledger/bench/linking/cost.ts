import type { CallRecord } from "../../src/links/cascade";
import type { LinkInput } from "../../src/links/link-input";
import type { Split, Truth } from "./truth";

export const percentile = (values: readonly number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0
    ? null
    : (sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ??
        null);
};

const sum = (
  calls: readonly CallRecord[],
  pick: (call: CallRecord) => number
) => calls.reduce((total, call) => total + pick(call), 0);

const costOf = (calls: readonly CallRecord[], events: number) => {
  const fresh = calls.filter((call) => !call.cached);
  return {
    events,
    calls: calls.length,
    usd: sum(calls, (call) => call.costUsd),
    freshCalls: fresh.length,
    freshUsd: sum(fresh, (call) => call.costUsd),
    inputTokens: sum(calls, (call) => call.inputTokens),
    usdPer1kEvents:
      (sum(calls, (call) => call.costUsd) * 1000) / Math.max(1, events),
    callsPer1kEvents: (calls.length * 1000) / Math.max(1, events),
    jevCallP95Ms: percentile(
      calls.filter((call) => call.ms > 0).map((call) => call.ms),
      0.95
    ),
  };
};

const orgsOnlyIn = (truth: Truth, split: Split) => {
  const splits = new Map<string, Set<Split>>();
  for (const item of truth.items.values()) {
    const seen = splits.get(item.orgId) ?? new Set<Split>();
    seen.add(item.split);
    splits.set(item.orgId, seen);
  }
  const mixed = [...splits.values()].some((seen) => seen.size > 1);
  return mixed
    ? undefined
    : new Set(
        [...splits].filter(([, seen]) => seen.has(split)).map(([org]) => org)
      );
};

export const costReport = (
  calls: readonly CallRecord[],
  inputs: readonly LinkInput[],
  truth: Truth,
  split: Split
) => {
  const linkCalls = calls.filter((call) => call.purpose === "link");
  const orgs = orgsOnlyIn(truth, split);
  return {
    corpus: costOf(linkCalls, inputs.length),
    split: orgs
      ? costOf(
          linkCalls.filter((call) => orgs.has(call.orgId)),
          inputs.filter((input) => orgs.has(input.organizationId)).length
        )
      : null,
  };
};
