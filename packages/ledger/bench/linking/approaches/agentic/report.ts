import type { ArenaRow } from "../../arena/score";
import { scoreArena } from "../../arena/score";
import type { Arena } from "../../arena/tiers";
import { arms, type Comparison } from "./comparison";
import { costSummary, extraCost } from "./cost-summary";

export const comparisonReport = (
  { world, familyOf }: Arena,
  paired: Comparison
) =>
  arms.map((arm, index) => {
    const rows = paired.flatMap((entry) =>
      entry[index] ? [entry[index]] : []
    );
    const score = scoreArena(world, familyOf, rows);
    const workOnly = scoreArena(
      world,
      familyOf,
      rows.map(
        (row): ArenaRow => ({
          ...row,
          decisions: row.decisions.filter(({ level }) => level === "work"),
        })
      )
    );
    return {
      arm,
      ...score,
      slices: Object.fromEntries(
        Object.entries(score.slices).map(([key, slice]) => [
          key,
          { ...slice, workOnly: workOnly.slices[key] },
        ])
      ),
      lookupCount: rows.reduce((total, row) => total + row.readKeys.length, 0),
      abstained: rows.filter(({ decisions }) => !decisions.length).length,
      extra: costSummary(
        paired.flatMap((entry) => {
          const initial = entry[0];
          const compared = entry[index];
          return initial && compared ? [extraCost(initial, compared)] : [];
        })
      ),
    };
  });
