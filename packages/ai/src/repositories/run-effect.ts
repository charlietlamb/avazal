import type { Effect } from "effect";

export type RunEffect = <A>(effect: Effect.Effect<A>) => Promise<A>;
