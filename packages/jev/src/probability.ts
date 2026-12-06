import { Schema } from "effect";

export const Probability = Schema.Number.pipe(
  Schema.between(0, 1),
  Schema.brand("Probability")
);
export type Probability = typeof Probability.Type;
