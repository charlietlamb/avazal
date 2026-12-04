import { Effect } from "effect";
import type { Arena } from "../arena/tiers";
import { compare, type Point } from "./comparison";
import { summarize } from "./report";

const lookupBudgets = [0, 1, 3, 5, 8];
const lowerBounds = [0.2, 0.35, 0.5];

const pointsFor = (repeat: number) =>
  [
    ...lookupBudgets.map((maxLookups) => ({
      name: `lookup-${maxLookups}`,
      arm: maxLookups === 0 ? ("static" as const) : ("agentic" as const),
      trial: { maxLookups, repeat },
    })),
    ...lowerBounds.map((bandLow) => ({
      name: `cascade-${bandLow}`,
      arm: "cascade" as const,
      trial: { maxLookups: 3, bandLow, repeat },
    })),
    {
      name: "cascade-0.35-verify",
      arm: "cascade" as const,
      trial: { maxLookups: 3, bandLow: 0.35, repeat, verify: true },
    },
  ] satisfies readonly (Point & { readonly name: string })[];

export const sweep = (arena: Arena, repeat: number) => {
  const points = pointsFor(repeat);
  return compare(arena, points).pipe(
    Effect.map((results) =>
      points.map(({ name, trial }, index) => {
        const rows = results.flatMap((group) => {
          const row = group[index];
          return row ? [row] : [];
        });
        const summary = summarize(arena, rows);
        return {
          point: name,
          trial,
          ...summary,
          routed: rows.filter(({ routed }) => routed).length,
          rows: rows.map(
            ({
              focal,
              decisions,
              failure,
              failedCalls,
              readKeys,
              routed,
              calls,
              ms,
            }) => ({
              organizationId: focal.organizationId,
              subject: focal.subject,
              occurredAt: focal.occurredAt,
              decisions,
              failure,
              failedCalls,
              readKeys,
              routed,
              calls: calls.map(({ cached, ms: providerMs, costUsd }) => ({
                cached: cached ?? false,
                ms: providerMs,
                costUsd,
              })),
              ms,
            })
          ),
        };
      })
    )
  );
};
