import { Effect } from "effect";
import type { LinkInput } from "../../../src/links/link-input";
import { bestDecisions } from "../approaches/judge/decision-evidence";
import { levels, type Variant } from "../approaches/judge/packed-questions";
import type { LinkDecision } from "../arena/contract";
import type { Arena } from "../arena/tiers";
import { calibration } from "../calibration";
import { identifierBearing } from "../paired-context";
import { clopperLower, ratio } from "../tally";
import { evaluatePolicies, labelled, policies } from "./dev-policy";

interface FocalRow {
  readonly decisions: readonly LinkDecision[];
  readonly failed?: boolean;
  readonly focal: LinkInput;
}

const bars = [0.7, 0.9, 0.97] as const;
const key = (target: string, relation: string) =>
  JSON.stringify([target, relation]);

const keySets = (
  { world, familyOf }: Arena,
  { focal, decisions, failed }: FocalRow
) => {
  const links = world.truth.links.filter(
    ({ fromSubject }) => fromSubject === focal.subject
  );
  const work = new Set(links.map(({ workItem }) => workItem));
  const exact = new Set(links.map(({ to, rel }) => key(to, rel)));
  const hits = ({ level, target, relation }: LinkDecision) =>
    level === "work"
      ? [...world.truth.itemsOf(target)].filter((item) => work.has(item))
      : [...exact].filter((item) => item === key(target, relation));
  return {
    exact,
    failed,
    work,
    hits,
    labelled: decisions.map((decision) => ({
      decision,
      org: focal.organizationId,
      label: hits(decision).length > 0,
    })),
    id: identifierBearing(focal) ? "id-bearing" : "id-free",
    family: familyOf(focal),
  };
};

const atBar = (
  rows: readonly {
    readonly gold: number;
    readonly failed?: boolean;
    readonly picks: readonly {
      readonly p: number;
      readonly hits: readonly string[];
    }[];
  }[],
  bar: number
) => {
  let n = 0;
  let correct = 0;
  let found = 0;
  let totalGold = 0;
  let negatives = 0;
  let abstained = 0;
  for (const { gold, picks, failed } of rows) {
    const kept = picks.filter(({ p }) => p >= bar);
    n += kept.length;
    correct += kept.filter(({ hits }) => hits.length > 0).length;
    found += new Set(kept.flatMap(({ hits }) => hits)).size;
    totalGold += gold;
    negatives += Number(gold === 0);
    abstained += Number(!failed && gold === 0 && kept.length === 0);
  }
  return {
    bar,
    n,
    precision: ratio(correct, n),
    recall: ratio(found, totalGold),
    abstainAccuracy: ratio(abstained, negatives),
    lower95: n === 0 ? null : clopperLower(correct, n),
  };
};

export const scoreDev = (
  arena: Arena,
  rows: readonly FocalRow[],
  variant: Variant
) =>
  Effect.gen(function* () {
    const inputs = rows.map((row) => keySets(arena, row));
    const observations = yield* labelled(inputs.flatMap((row) => row.labelled));
    const byInput = new Map(observations.map((row) => [row.decision, row]));
    const evaluate = evaluatePolicies(variant, observations);
    const slices = Map.groupBy(
      inputs.flatMap((input) =>
        ["all", input.id, input.family, `${input.family}|${input.id}`].map(
          (slice) => [slice, input] as const
        )
      ),
      ([slice]) => slice
    );
    return Object.fromEntries(
      policies
        .filter((policy) => policy !== "learned" || variant === "decomposed")
        .map((policy) => {
          const scored = new Map(
            inputs.map((input) => [
              input,
              input.labelled.flatMap(({ decision }) => {
                const row = byInput.get(decision);
                const output = row && evaluate(policy, row);
                return row && output
                  ? [{ ...decision, ...output, meta: row.meta }]
                  : [];
              }),
            ])
          );
          return [
            policy,
            Object.fromEntries(
              Array.from(slices, ([slice, entries]) => [
                slice,
                Object.fromEntries(
                  levels.map((level) => {
                    const scoredRows = entries.map(([, input]) => {
                      const answers = (scored.get(input) ?? []).filter(
                        (pick) => pick.level === level
                      );
                      const picks = bestDecisions(answers).map((pick) => ({
                        p: pick.confidence,
                        hits: input.hits(pick),
                      }));
                      return {
                        gold: input[level].size,
                        failed: input.failed,
                        picks,
                        candidates: answers.length,
                      };
                    });
                    const points = scoredRows.flatMap(({ picks }) =>
                      picks.map(({ p, hits }) => ({
                        p,
                        label: hits.length > 0,
                      }))
                    );
                    const reliability = calibration(points);
                    return [
                      level,
                      {
                        ece: points.length ? reliability.ece : null,
                        eceN: reliability.n,
                        reliability: reliability.bins.filter(({ n }) => n > 0),
                        focals: scoredRows.length,
                        failedFocals: scoredRows.filter(({ failed }) => failed)
                          .length,
                        gold: scoredRows.reduce(
                          (sum, row) => sum + row.gold,
                          0
                        ),
                        negativeFocals: scoredRows.filter(
                          ({ gold }) => gold === 0
                        ).length,
                        candidates: scoredRows.reduce(
                          (sum, row) => sum + row.candidates,
                          0
                        ),
                        bars: (policy === "conformal"
                          ? [0, ...bars]
                          : bars
                        ).map((bar) => atBar(scoredRows, bar)),
                      },
                    ];
                  })
                ),
              ])
            ),
          ];
        })
    );
  });
