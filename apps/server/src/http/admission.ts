import { Headers, HttpTraceContext } from "@effect/platform";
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

const SLACK_EVENTS_PATH = "/webhooks/slack/events";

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

    const admit =
      (fetch: Fetch): Fetch =>
      (request) => {
        if (isAlwaysServed(request)) {
          return fetch(request);
        }
        const handle = Effect.promise(() => fetch(request));
        const slack = new URL(request.url).pathname === SLACK_EVENTS_PATH;
        const admitted = slack
          ? lanes
              .acks(handle.pipe(Effect.withSpan("SlackWebhook.admitted")))
              .pipe(
                Effect.withSpan("SlackWebhook.ackReady", {
                  parent: Option.getOrUndefined(
                    HttpTraceContext.w3c(Headers.fromInput(request.headers))
                  ),
                })
              )
          : lanes.requests(handle);
        return run(admitted).then(Option.getOrElse(busy));
      };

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
