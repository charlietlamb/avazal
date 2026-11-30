import { Context, Effect, Layer, Option, Runtime } from "effect";
import { type BulkheadOptions, makeBulkhead } from "./bulkhead";
import { type Fetch, isAlwaysServed, serverBusy } from "./server-busy";

const ADMISSION: BulkheadOptions = {
  running: 12,
  queued: 48,
  wait: "5 seconds",
};

export const makeAdmission = (options: BulkheadOptions = ADMISSION) =>
  Effect.gen(function* () {
    const bounded = yield* makeBulkhead(options);
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    let rejected = 0;

    const busy = () => {
      rejected += 1;
      return serverBusy();
    };

    const admit =
      (fetch: Fetch): Fetch =>
      (request) =>
        isAlwaysServed(request)
          ? fetch(request)
          : run(bounded(Effect.promise(() => fetch(request)))).then(
              Option.getOrElse(busy)
            );

    const drainRejected = Effect.sync(() => {
      const count = rejected;
      rejected = 0;
      return count;
    });

    return { admit, drainRejected };
  });

interface AdmissionShape {
  readonly admit: (fetch: Fetch) => Fetch;
  readonly drainRejected: Effect.Effect<number>;
}

export class Admission extends Context.Tag("@avazal/server/Admission")<
  Admission,
  AdmissionShape
>() {}

export const AdmissionLive = Layer.effect(
  Admission,
  Effect.map(makeAdmission(), Admission.of)
);
