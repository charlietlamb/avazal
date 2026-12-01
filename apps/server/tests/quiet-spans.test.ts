import { expect, test } from "bun:test";
import { Context, Exit, Option, Tracer } from "effect";
import {
  MAX_ATTRIBUTE_LENGTH,
  MAX_SPAN_ATTRIBUTES,
  MAX_SPAN_EVENTS,
  quietTracer,
} from "../src/observability/quiet-spans";

interface Recorded {
  readonly attributes: Map<string, unknown>;
  events: number;
  readonly name: string;
}

const MS = 1_000_000n;

const recorder = () => {
  const ended: Recorded[] = [];
  const tracer = quietTracer(
    Tracer.make({
      context: (f) => f(),
      span: (name, parent, context, links, startTime, kind) => {
        const recorded: Recorded = { name, attributes: new Map(), events: 0 };
        const span: Tracer.Span = {
          _tag: "Span",
          name,
          spanId: name,
          traceId: "trace",
          parent,
          context,
          status: { _tag: "Started", startTime },
          attributes: recorded.attributes,
          links,
          sampled: true,
          kind,
          attribute: (key, value) => {
            recorded.attributes.set(key, value);
          },
          event: () => {
            recorded.events += 1;
          },
          addLinks: () => undefined,
          end: () => {
            ended.push(recorded);
          },
        };
        return span;
      },
    })
  );
  const start = (name: string, parent?: Tracer.AnySpan) =>
    tracer.span(
      name,
      Option.fromNullable(parent),
      Context.empty(),
      [],
      0n,
      "internal"
    );
  return {
    ended: () => ended.map((span) => span.name),
    recorded: ended,
    start,
  };
};

const ok = Exit.void;

test("a fast successful GET and everything under it are not exported", () => {
  const { start, ended } = recorder();
  const request = start("http.server GET");
  const read = start("ChatReads.messages", request);
  request.attribute("http.response.status_code", 200);
  read.end(5n * MS, ok);
  request.end(10n * MS, ok);
  expect(ended()).toEqual([]);
});

test("slow and server error GETs still export", () => {
  const { start, ended } = recorder();
  start("http.server GET").end(150n * MS, ok);
  const broken = start("http.server GET");
  broken.attribute("http.response.status_code", 503);
  broken.end(2n * MS, ok);
  expect(ended()).toEqual(["http.server GET", "http.server GET"]);
});

test("a failed span keeps the rest of its request tree", () => {
  const { start, ended } = recorder();
  const request = start("http.server GET");
  start("ChatReads.viewer", request).end(1n * MS, ok);
  start("ChatReads.members", request).end(2n * MS, Exit.die("boom"));
  request.attribute("http.response.status_code", 404);
  request.end(3n * MS, ok);
  expect(ended()).toEqual(["ChatReads.members", "http.server GET"]);
});

test("writes and jobs export however fast they are", () => {
  const { start, ended } = recorder();
  start("http.server POST").end(1n * MS, ok);
  start("JobQueue.consume").end(1n * MS, ok);
  expect(ended()).toEqual(["http.server POST", "JobQueue.consume"]);
});

test("events, attribute count and attribute length are capped", () => {
  const { start, recorded } = recorder();
  const span = start("JobQueue.consume");
  for (let index = 0; index < MAX_SPAN_EVENTS * 3; index++) {
    span.event("log", 0n);
  }
  for (let index = 0; index < MAX_SPAN_ATTRIBUTES * 2; index++) {
    span.attribute(`key.${index}`, index);
  }
  span.attribute("key.0", "x".repeat(MAX_ATTRIBUTE_LENGTH * 4));
  span.end(1n * MS, ok);
  const [only] = recorded;
  expect(only?.events).toBe(MAX_SPAN_EVENTS);
  expect(only?.attributes.size).toBe(MAX_SPAN_ATTRIBUTES);
  expect(String(only?.attributes.get("key.0")).length).toBe(
    MAX_ATTRIBUTE_LENGTH
  );
});
