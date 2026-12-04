import { Schema } from "effect";
import type { LinkDecision } from "../../arena/contract";

const Evidence = Schema.Struct({
  bucket: Schema.String,
  features: Schema.Array(Schema.Number.pipe(Schema.between(0, 1))),
  multi: Schema.Boolean,
  rule: Schema.String,
});
type Evidence = typeof Evidence.Type;
const json = Schema.parseJson(Evidence);

export const writeEvidence = Schema.encodeSync(json);
export const readEvidence = Schema.decodeUnknownOption(json);

export type ScoredDecision = LinkDecision & { readonly meta: Evidence };

export const bestDecisions = (entries: readonly ScoredDecision[]) => {
  const byBucket = Map.groupBy(
    entries.filter(({ abstain }) => !abstain),
    ({ meta, level, target }) =>
      meta.multi && level === "exact"
        ? JSON.stringify([meta.bucket, target])
        : meta.bucket
  );
  return [...byBucket.values()].flatMap((rows) => {
    const [first] = rows.sort((a, b) => b.confidence - a.confidence);
    if (!first) {
      return [];
    }
    const tied = rows.some(
      (row) =>
        row.confidence === first.confidence &&
        (row.target !== first.target ||
          (row.level === "exact" && row.relation !== first.relation))
    );
    return tied ? [] : [first];
  });
};
