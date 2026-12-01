import { Context, Effect, Layer, Option, Runtime } from "effect";
import { type BulkheadOptions, makeBulkhead } from "./bulkhead";
import { type Fetch, isAlwaysServed, serverBusy } from "./server-busy";

const REQUESTS: BulkheadOptions = {
  running: 12,
  queued: 48,
  wait: "5 seconds",
};

const ACKS: BulkheadOptions = {
  running: 32,
  queued: 512,
  wait: "2500 millis",
};

const ACK_PATHS: ReadonlySet<string> = new Set(["/webhooks/slack/events"]);

export const makeAdmission = (
  requests: BulkheadOptions = REQUESTS,
  acks: BulkheadOptions = ACKS
) =>
  Effect.gen(function* () {
    const lanes = {
      requests: yield* makeBulkhead(requests),
      acks: yield* makeBulkhead(acks),
    };
    const run = Runtime.runPromise(yield* Effect.runtime<never>());
    let rejected = 0;

    const busy = () => {
      rejected += 1;
      return serverBusy();
    };

    const laneOf = (request: Request) =>
      ACK_PATHS.has(new URL(request.url).pathname)
        ? lanes.acks
        : lanes.requests;

    const admit =
      (fetch: Fetch): Fetch =>
      (request) =>
        isAlwaysServed(request)
          ? fetch(request)
          : run(laneOf(request)(Effect.promise(() => fetch(request)))).then(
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
