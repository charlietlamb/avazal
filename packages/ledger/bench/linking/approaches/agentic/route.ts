type Level = "work" | "exact";

interface Scored {
  readonly candidate: { readonly level: Level };
  readonly confidence: number;
  readonly relation?: string | undefined;
}

const bandLow = 0.35;
const bandHigh = 0.8;
const suggest = 0.65;
const ambiguityMargin = 0.1;

export const levels = ["work", "exact"] as const;

const viable = <T extends Scored>(rows: readonly T[], level: Level) =>
  rows
    .filter((row) => row.candidate.level === level && row.relation)
    .sort((left, right) => right.confidence - left.confidence);

export const middleLevels = (rows: readonly Scored[]) =>
  levels.filter((level) => {
    const [best, runnerUp] = viable(rows, level);
    if (!best || best.confidence < bandLow) {
      return false;
    }
    return (
      best.confidence < bandHigh ||
      (level === "work" &&
        runnerUp !== undefined &&
        best.confidence - runnerUp.confidence < ambiguityMargin)
    );
  });

export const suggestions = <T extends Scored>(rows: readonly T[]) => {
  const [work, alternative] = viable(rows, "work");
  const exact = viable(rows, "exact").filter(
    (row) => row.confidence >= suggest
  );
  return work &&
    work.confidence >= suggest &&
    work.confidence - (alternative?.confidence ?? 0) >= ambiguityMargin
    ? [work, ...exact]
    : exact;
};
