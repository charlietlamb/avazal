import { readFileSync } from "node:fs";
import { Schema } from "effect";

export const EDIT_GRACE_MS = 60_000;

export const PrHistory = Schema.Struct({
  number: Schema.Number,
  title: Schema.optional(Schema.String),
  body: Schema.optional(Schema.NullOr(Schema.String)),
  comments: Schema.Array(
    Schema.Struct({
      createdAt: Schema.String,
      body: Schema.NullOr(Schema.String),
    })
  ),
  pushes: Schema.Array(
    Schema.Struct({ sha: Schema.String, at: Schema.String, ref: Schema.String })
  ),
});
export type PrHistory = typeof PrHistory.Type;

const decode = Schema.decodeUnknownSync(Schema.parseJson(PrHistory));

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
