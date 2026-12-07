interface Pair {
  readonly from: string;
  readonly to: string;
}

interface Judgement extends Pair {
  readonly confidence: number;
  readonly rel: string;
}

interface Standing extends Judgement {
  readonly decider?: string | null;
}

export interface Asked {
  readonly asked: ReadonlySet<string>;
  readonly decider: string;
  readonly gone: ReadonlySet<string>;
}

const MATERIAL = 0.15;

export const pairKey = ({ from, to }: Pair) => `${from}|${to}`;

export const standingGone = (
  standing: readonly Pair[],
  present: ReadonlySet<string>
) => new Set(standing.filter(({ to }) => !present.has(to)).map(pairKey));

const strongest = <J extends Judgement>(rows: readonly J[]) =>
  rows.reduce<J | undefined>(
    (best, row) =>
      best === undefined || row.confidence > best.confidence ? row : best,
    undefined
  );

const overrides = (
  fresh: Judgement,
  held: Standing | undefined,
  decider: string
) =>
  held === undefined ||
  held.decider === decider ||
  fresh.confidence > held.confidence + (fresh.rel === held.rel ? 0 : MATERIAL);

export const settledJudged = <F extends Judgement, S extends Standing>(
  found: readonly F[],
  standing: readonly S[],
  { asked, decider, gone }: Asked
) => {
  const freshOf = Map.groupBy(found, pairKey);
  const heldOf = Map.groupBy(standing, pairKey);
  return [...new Set([...freshOf.keys(), ...heldOf.keys()])].reduce<{
    kept: F[];
    retracted: S[];
  }>(
    ({ kept, retracted }, pair) => {
      const held = heldOf.get(pair) ?? [];
      const fresh = strongest(freshOf.get(pair) ?? []);
      if (gone.has(pair)) {
        return { kept, retracted: [...retracted, ...held] };
      }
      if (fresh === undefined) {
        const dropped = asked.has(pair)
          ? held.filter((row) => row.decider === decider)
          : [];
        return { kept, retracted: [...retracted, ...dropped] };
      }
      const best = strongest(held);
      if (!overrides(fresh, best, decider)) {
        return { kept, retracted };
      }
      return {
        kept: [...kept, fresh],
        retracted: [
          ...retracted,
          ...held.filter((row) => row.rel !== fresh.rel),
        ],
      };
    },
    { kept: [], retracted: [] }
  );
};
