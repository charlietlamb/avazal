import { readFileSync } from "node:fs";
import { Schema } from "effect";

export const EDIT_GRACE_MS = 60_000;

export const PrHistory = Schema.Struct({
  number: Schema.Number,
  renames: Schema.Array(
    Schema.Struct({ at: Schema.String, from: Schema.String })
  ),
  openingBase: Schema.optional(Schema.String),
  gaps: Schema.optional(
    Schema.Array(Schema.Struct({ from: Schema.String, to: Schema.String }))
  ),
  body: Schema.optional(Schema.NullOr(Schema.String)),
  comments: Schema.Array(
    Schema.Struct({
      createdAt: Schema.String,
      body: Schema.NullOr(Schema.String),
    })
  ),
});
export type PrHistory = typeof PrHistory.Type;

const decode = Schema.decodeUnknownSync(Schema.parseJson(PrHistory));

export const titleAt = (
  { renames }: PrHistory,
  current: string,
  time: number
) => renames.find(({ at }) => time < Date.parse(at))?.from ?? current;

export const closedBetween = (gaps: PrHistory["gaps"], time: number) =>
  (gaps ?? []).some(
    ({ from, to }) => Date.parse(from) < time && time < Date.parse(to)
  );

export const loadHistory = (): ReadonlyMap<number, PrHistory> =>
  new Map(
    readFileSync(new URL("raw/pr-history.jsonl", import.meta.url), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const history = decode(line);
        return [history.number, history] as const;
      })
  );

export const loadEditedReviews = (): ReadonlySet<number> =>
  new Set(
    Schema.decodeUnknownSync(Schema.parseJson(Schema.Array(Schema.Number)))(
      readFileSync(new URL("raw/edited-reviews.json", import.meta.url), "utf8")
    )
  );
