import { Schema } from "effect";

export const STRATA = [
  "commit",
  "pr-id",
  "pr-free",
  "comment-review",
  "deploy",
  "ticket",
  "chat-id",
  "chat-free",
] as const;
export const Stratum = Schema.Literal(...STRATA);
export type Stratum = typeof Stratum.Type;

export const JOIN_STRATA: ReadonlySet<Stratum> = new Set([
  "commit",
  "pr-id",
  "pr-free",
  "comment-review",
  "deploy",
]);

export const V2_SPLITS = ["dev", "test", "confirm"] as const;
export type V2Split = (typeof V2_SPLITS)[number];

const WINDOWS: Readonly<Record<V2Split, readonly [string, string]>> = {
  dev: ["2026-10-18T00:00:00Z", "2026-11-20T00:00:00Z"],
  test: ["2026-11-21T00:00:00Z", "2026-11-28T00:00:00Z"],
  confirm: ["2026-11-29T00:00:00Z", "2026-12-04T16:00:00Z"],
};

export const windowOf = (iso: string) =>
  V2_SPLITS.find((split) => {
    const [from, to] = WINDOWS[split];
    return (
      Date.parse(iso) >= Date.parse(from) && Date.parse(iso) < Date.parse(to)
    );
  });

export const PROPOSED_WEIGHTS: Readonly<Record<Stratum, number>> = {
  commit: 35,
  "pr-id": 10,
  "pr-free": 5,
  "comment-review": 10,
  deploy: 5,
  ticket: 10,
  "chat-id": 5,
  "chat-free": 20,
};
