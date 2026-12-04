import { ratio } from "./tally";

export const tally = () => ({
  total: 0,
  trusted: 0,
  found: 0,
  endpoints: 0,
  reached: 0,
  shortlisted: 0,
  open: 0,
});

export type Tally = ReturnType<typeof tally>;

export interface Outcome {
  readonly endpoints: boolean;
  readonly found: boolean;
  readonly reached: boolean;
  readonly shortlisted: boolean;
  readonly trusted: boolean;
}

export const record = (entry: Tally, outcome: Outcome) => {
  entry.total += 1;
  entry.trusted += Number(outcome.trusted);
  entry.found += Number(outcome.found);
  entry.endpoints += Number(outcome.endpoints);
  entry.reached += Number(outcome.reached);
  entry.open += Number(!outcome.trusted);
  entry.shortlisted += Number(!outcome.trusted && outcome.shortlisted);
};

export const recall = (entry: Tally) => ({
  ...entry,
  recall: ratio(entry.found, entry.total),
  endpointRecall: ratio(entry.endpoints, entry.total),
  reach: ratio(entry.reached, entry.total),
  inferredRecall: ratio(entry.found - entry.trusted, entry.open),
  shortlistRecall: ratio(entry.shortlisted, entry.open),
});
