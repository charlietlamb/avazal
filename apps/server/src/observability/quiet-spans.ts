import { Cause, Exit, Option, Predicate, Tracer } from "effect";

const QUIET_SPANS = new Set([
  "SealedTables.open",
  "Keyring.forScope",
  "http.server GET",
  "http.server HEAD",
]);
const SLOW_NANOS = 100_000_000n;
const SERVER_ERROR = 500;
export const MAX_SPAN_EVENTS = 32;
export const MAX_SPAN_ATTRIBUTES = 64;
export const MAX_ATTRIBUTE_LENGTH = 1024;
const QUIET = Symbol.for("@avazal/server/QuietTree");

interface QuietTree {
  keep: boolean;
}

const treeOf = (span: Tracer.AnySpan): QuietTree | undefined =>
  QUIET in span ? (span[QUIET] as QuietTree) : undefined;

const failed = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) && !Cause.isInterruptedOnly(exit.cause);

const bounded = (value: unknown) =>
  Predicate.isString(value) && value.length > MAX_ATTRIBUTE_LENGTH
    ? value.slice(0, MAX_ATTRIBUTE_LENGTH)
    : value;

export const quietTracer = (tracer: Tracer.Tracer): Tracer.Tracer =>
  Tracer.make({
    context: (f, fiber) => tracer.context(f, fiber),
    span: (name, parent, ...rest) => {
      const span = tracer.span(name, parent, ...rest);
      const tree =
        Option.getOrUndefined(Option.flatMapNullable(parent, treeOf)) ??
        (QUIET_SPANS.has(name) ? { keep: false } : undefined);
      const attributes = new Set<string>();
      let events = 0;
      let serverError = false;
      return Object.assign(Object.create(span), {
        [QUIET]: tree,
        attribute: (key: string, value: unknown) => {
          if (key === "http.response.status_code") {
            serverError = Number(value) >= SERVER_ERROR;
          }
          if (attributes.size < MAX_SPAN_ATTRIBUTES || attributes.has(key)) {
            attributes.add(key);
            span.attribute(key, bounded(value));
          }
        },
        event: (
          eventName: string,
          startTime: bigint,
          eventAttributes?: Record<string, unknown>
        ) => {
          events += 1;
          if (events <= MAX_SPAN_EVENTS) {
            span.event(eventName, startTime, eventAttributes);
          }
        },
        end: (endTime: bigint, exit: Exit.Exit<unknown, unknown>) => {
          if (tree === undefined) {
            return span.end(endTime, exit);
          }
          tree.keep ||=
            serverError ||
            failed(exit) ||
            endTime - span.status.startTime >= SLOW_NANOS;
          if (tree.keep) {
            span.end(endTime, exit);
          }
        },
      });
    },
  });
