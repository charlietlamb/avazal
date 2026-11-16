import { appendFileSync } from "node:fs";
import { Config, Effect, Layer, Option, Tracer } from "effect";

const nanosToMs = (nanos: bigint) => Number(nanos / 1000n) / 1000;

const recordingTracer = (file: string) => {
  let next = 0;
  const newId = () => {
    next += 1;
    return next.toString(16).padStart(16, "0");
  };
  return Tracer.make({
    context: (run) => run(),
    span: (name, parent, context, links, startTime, kind) => {
      const attributes = new Map<string, unknown>();
      const parentSpan = Option.getOrUndefined(parent);
      const span: Tracer.Span = {
        _tag: "Span",
        name,
        spanId: newId(),
        traceId: parentSpan?.traceId ?? newId(),
        parent,
        context,
        status: { _tag: "Started", startTime },
        attributes,
        links,
        sampled: true,
        kind,
        end: (endTime, exit) => {
          (span as { status: Tracer.SpanStatus }).status = {
            _tag: "Ended",
            startTime,
            endTime,
            exit,
          };
          appendFileSync(
            file,
            `${JSON.stringify({
              name,
              traceId: span.traceId,
              spanId: span.spanId,
              parentId: parentSpan?.spanId ?? null,
              startMs: nanosToMs(startTime),
              durationMs: nanosToMs(endTime - startTime),
              ok: exit._tag === "Success",
              attributes: Object.fromEntries(
                [...attributes].map(([key, value]) => [key, String(value)])
              ),
            })}\n`
          );
        },
        attribute: (key, value) => {
          attributes.set(key, value);
        },
        event: () => undefined,
        addLinks: () => undefined,
      };
      return span;
    },
  });
};

export const PerfTracerLive = Layer.unwrapEffect(
  Effect.map(Config.option(Config.string("PERF_TRACE_FILE")), (file) =>
    Option.match(file, {
      onNone: () => Layer.empty,
      onSome: (path) => Layer.setTracer(recordingTracer(path)),
    })
  )
);
