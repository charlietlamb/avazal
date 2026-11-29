import { Cause, Exit, Tracer } from "effect";

const QUIET_SPANS = new Set(["SealedTables.open", "Keyring.forScope"]);
const SLOW_NANOS = 100_000_000n;

const exported = (
  span: Tracer.Span,
  endTime: bigint,
  exit: Exit.Exit<unknown, unknown>
) =>
  !QUIET_SPANS.has(span.name) ||
  (Exit.isFailure(exit) && !Cause.isInterruptedOnly(exit.cause)) ||
  endTime - span.status.startTime >= SLOW_NANOS;

export const quietTracer = (tracer: Tracer.Tracer): Tracer.Tracer =>
  Tracer.make({
    context: (f, fiber) => tracer.context(f, fiber),
    span: (...args) => {
      const span = tracer.span(...args);
      return Object.assign(Object.create(span), {
        end: (endTime: bigint, exit: Exit.Exit<unknown, unknown>) => {
          if (exported(span, endTime, exit)) {
            span.end(endTime, exit);
          }
        },
      });
    },
  });
