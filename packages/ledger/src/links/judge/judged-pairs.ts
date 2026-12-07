interface Judgement {
  readonly confidence: number;
  readonly from: string;
  readonly rel: string;
  readonly to: string;
}

const pairOf = ({ from, to }: Judgement) => `${from}|${to}`;

export const strongestJudged = <F extends Judgement, S extends Judgement>(
  found: readonly F[],
  standing: readonly S[]
) => {
  const winner = new Map<string, Judgement>();
  for (const row of found) {
    const best = winner.get(pairOf(row));
    if (best === undefined || row.confidence > best.confidence) {
      winner.set(pairOf(row), row);
    }
  }
  for (const row of standing) {
    const best = winner.get(pairOf(row));
    if (best !== undefined && row.confidence > best.confidence) {
      winner.set(pairOf(row), row);
    }
  }
  const wins = (row: Judgement) => winner.get(pairOf(row)) === row;
  return {
    kept: found.filter(wins),
    retracted: standing.filter((row) => winner.has(pairOf(row)) && !wins(row)),
  };
};
