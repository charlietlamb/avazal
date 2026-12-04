import { Effect } from "effect";

export interface Example {
  readonly candidate: string;
  readonly focal: string;
  readonly verdict: "confirmed" | "rejected";
}

export interface Card {
  readonly candidateCards: readonly {
    readonly label: string;
    readonly text: string;
  }[];
  readonly context?: string;
  readonly examples: readonly Example[];
  readonly focal: string;
  readonly level: "work" | "exact" | "joint";
}

export type Judge<E = never, R = never> = (
  card: Card,
  fallback: string | undefined
) => Effect.Effect<string | undefined, E, R>;

export const dryJudge: Judge = (_card, fallback) => Effect.succeed(fallback);
