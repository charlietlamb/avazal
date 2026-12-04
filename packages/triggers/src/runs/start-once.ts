import { Effect, Option } from "effect";

export interface StartOnce<Id, Run, A, R, EI, EP, ES> {
  readonly holdReservation: boolean;
  readonly insert: (requestId: Id) => Effect.Effect<Option.Option<Run>, EI>;
  readonly replay: (requestId: Id) => Effect.Effect<A, EP>;
  readonly reserve: Effect.Effect<Id, R>;
  readonly start: (run: Run, requestId: Id) => Effect.Effect<A, ES>;
}

export const startOnce = <Id, Run, A, R, EI, EP, ES>({
  holdReservation,
  insert,
  replay,
  reserve,
  start,
}: StartOnce<Id, Run, A, R, EI, EP, ES>) => {
  const allocate = Effect.flatMap(reserve, (requestId) =>
    Effect.map(insert(requestId), (created) => ({ created, requestId }))
  );
  return Effect.flatMap(
    holdReservation ? Effect.uninterruptible(allocate) : allocate,
    ({ created, requestId }): Effect.Effect<A, EP | ES> =>
      Option.match(created, {
        onNone: () => replay(requestId),
        onSome: (run) => start(run, requestId),
      })
  );
};
