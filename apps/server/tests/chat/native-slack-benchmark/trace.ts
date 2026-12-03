import { Effect, Tracer } from "effect";
import { percentiles } from "./measure";

const stages = new Set([
  "NativeSlackIngress.select",
  "NativeSlackIngress.persist",
  "NativeSlackInbox.admit",
  "NativeSlackInbox.processDelivery",
  "TriggerRuns.launchNative",
  "TriggerRuns.queueNative",
  "TriggerRuns.wakeNative",
  "RunWatcher.claim",
  "NativeSlack.step",
  "NativeSlack.execute",
  "NativeSlack.decide",
  "NativeSlack.decideModel",
  "NativeSlack.deliver",
  "NativeSlack.sendProvider",
  "NativeSlackProvider.canRead",
  "NativeSlackProvider.evidence",
  "NativeSlackProvider.destination",
  "NativeSlackProvider.send",
  "ChatTokens.accessToken",
  "Connections.storedAccessToken",
]);

const SAMPLE_LIMIT = 10_000;
const NANOS_PER_MS = 1_000_000;

export const makeStageTrace = Effect.map(Effect.tracer, (underlying) => {
  const readings = new Map<string, { count: number; samples: number[] }>();
  const tracer = Tracer.make({
    context: (f, fiber) => underlying.context(f, fiber),
    span: (name, parent, context, links, start, kind) => {
      const span = underlying.span(name, parent, context, links, start, kind);
      if (!stages.has(name)) {
        return span;
      }
      return {
        ...span,
        get status() {
          return span.status;
        },
        attribute: (key, value) => span.attribute(key, value),
        event: (event, time, attrs) => span.event(event, time, attrs),
        addLinks: (more) => span.addLinks(more),
        end: (end, exit) => {
          span.end(end, exit);
          const record = readings.get(name) ?? { count: 0, samples: [] };
          record.count += 1;
          if (record.samples.length < SAMPLE_LIMIT) {
            record.samples.push(Number(end - start) / NANOS_PER_MS);
          }
          readings.set(name, record);
        },
      };
    },
  });

  return {
    tracer,
    reset: Effect.sync(() => readings.clear()),
    snapshot: Effect.sync(() =>
      Object.fromEntries(
        [...readings].map(([name, { count, samples }]) => [
          name,
          { count, ...percentiles(samples) },
        ])
      )
    ),
  };
});
