import { Effect } from "effect";
import type { KeyDestroyed, KeyUnavailable } from "../errors";
import type { DataKeyId } from "../keys/data-keys/data-key-id";
import type { DataKeyStoreShape } from "../keys/data-keys/data-key-store";
import { summarizeCause } from "../log-redaction";
import type { KeyScope } from "../scopes/scope";
import type { SealCounter } from "../scopes/scope-keys";

export const ROTATE_AFTER_SEALS = 2 ** 30;

interface Counted {
  readonly counter: SealCounter;
  readonly scope: KeyScope;
}

export const makeSealAccounting = (
  store: Pick<DataKeyStoreShape, "reserveSeals">,
  rotate: (
    scope: KeyScope
  ) => Effect.Effect<unknown, KeyDestroyed | KeyUnavailable>
) =>
  Effect.sync(() => {
    const counters = new Map<DataKeyId, Counted>();

    const counterOf = (id: DataKeyId, scope: KeyScope) => {
      const known = counters.get(id);
      if (known !== undefined) {
        return known.counter;
      }
      const counted: Counted = { scope, counter: { pending: 0 } };
      counters.set(id, counted);
      return counted.counter;
    };

    const forget = (id: DataKeyId) => {
      counters.delete(id);
    };

    const flush = (id: DataKeyId) =>
      Effect.gen(function* () {
        const counted = counters.get(id);
        const taken = counted?.counter.pending ?? 0;
        if (counted === undefined || taken === 0) {
          return;
        }
        counted.counter.pending -= taken;
        const total = yield* store.reserveSeals(id, taken);
        if (total > ROTATE_AFTER_SEALS) {
          counters.delete(id);
          yield* rotate(counted.scope);
        }
      });

    const flushAll = Effect.suspend(() =>
      Effect.forEach([...counters.keys()], (id) =>
        flush(id).pipe(
          Effect.catchAllCause((cause) =>
            Effect.logWarning("seal count flush failed").pipe(
              Effect.annotateLogs({ id, error: summarizeCause(cause) })
            )
          )
        )
      )
    );

    return { counterOf, flush, flushAll, forget };
  });
