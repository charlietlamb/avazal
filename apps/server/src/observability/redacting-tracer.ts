import { redactAttribute, summarizeCause } from "@avazal/crypto/log-redaction";
import { Cause, Exit, Record, Tracer } from "effect";

const labelledFailure = (label: string) =>
  Object.assign(new Error(label), { name: label, stack: label });

const sealExit = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit) && !Cause.isInterruptedOnly(exit.cause)
    ? Exit.fail(labelledFailure(summarizeCause(exit.cause)))
    : exit;

const redactRecord = (attributes: Record<string, unknown>) =>
  Record.map(attributes, (value, key) => redactAttribute(key, value));

const redactSpan = (span: Tracer.Span): Tracer.Span =>
  Object.assign(Object.create(span), {
    attribute: (key: string, value: unknown) =>
      span.attribute(key, redactAttribute(key, value)),
    event: (
      name: string,
      startTime: bigint,
      attributes?: Record<string, unknown>
    ) => span.event(name, startTime, attributes && redactRecord(attributes)),
    end: (endTime: bigint, exit: Exit.Exit<unknown, unknown>) =>
      span.end(endTime, sealExit(exit)),
  });

export const redactingTracer = (tracer: Tracer.Tracer): Tracer.Tracer =>
  Tracer.make({
    context: (f, fiber) => tracer.context(f, fiber),
    span: (...args) => redactSpan(tracer.span(...args)),
  });
