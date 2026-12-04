import { Effect } from "effect";

export const tracedQuery =
  (service: string) =>
  (method: string) =>
  <A>(run: () => Promise<A>) =>
    Effect.promise(run).pipe(Effect.withSpan(`${service}.${method}`));
