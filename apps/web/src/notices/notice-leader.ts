import { Effect } from "effect";

export type NoticeLocks = Pick<LockManager, "request">;

export const asLeader = <E>(
  locks: NoticeLocks | undefined,
  name: string,
  lead: Effect.Effect<void, E>
): Effect.Effect<void, E> =>
  locks === undefined
    ? lead
    : Effect.async<void, E>((_resume, signal) => {
        locks
          .request(name, { signal }, () => Effect.runPromise(lead, { signal }))
          .catch(() => undefined);
      });
