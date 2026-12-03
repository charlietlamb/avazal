import {
  NativeExecution,
  SlackDecision,
  type SlackEvidence,
  type SlackNativeInput,
} from "@avazal/schema/ambient/triggers/native-slack";
import type { Member } from "@avazal/schema/principal";
import { Effect, Option, Schema } from "effect";
import { SlackNative } from "../../ports/slack-native";

const MAX_ITEMS = 40;

const boundedEvidence = (
  input: SlackNativeInput,
  evidence: readonly SlackEvidence[]
) => {
  const { event } = input;
  return evidence
    .filter(
      ({ source, occurredAt }) =>
        input.readScope.includes(source.conversationId) &&
        (event._tag === "SlackMessage"
          ? source.conversationId === event.conversationId &&
            source.messageId === event.messageId
          : occurredAt >= event.since && occurredAt < event.occurredAt)
    )
    .slice(0, MAX_ITEMS)
    .map((item) => ({ ...item, text: item.text.slice(0, 3000) }));
};

const decode = Schema.decodeUnknownOption(SlackDecision);
const decodeExecution = Schema.decodeUnknownOption(NativeExecution);

const validate = (
  raw: unknown,
  evidence: readonly SlackEvidence[],
  requestedModel: string | undefined
) => {
  const decision = decode(raw);
  if (Option.isNone(decision)) {
    const blocked = decodeExecution(raw);
    if (
      Option.isSome(blocked) &&
      blocked.value._tag === "ExecutionBlocked" &&
      blocked.value.reason === "model_unavailable"
    ) {
      return blocked.value;
    }
    return { _tag: "ExecutionBlocked", reason: "invalid_result" } as const;
  }
  const result = decision.value;
  if (result._tag === "SlackResult") {
    if (
      !result.sources.every((source) =>
        evidence.some(
          (item) =>
            item.source.conversationId === source.conversationId &&
            item.source.messageId === source.messageId
        )
      )
    ) {
      return { _tag: "ExecutionBlocked", reason: "invalid_result" } as const;
    }
    if (
      result.resolvedModel === undefined ||
      (requestedModel !== undefined && requestedModel !== result.resolvedModel)
    ) {
      return {
        _tag: "ExecutionBlocked",
        reason: "model_unavailable",
      } as const;
    }
  }
  return result;
};

export const makeDecide = Effect.gen(function* () {
  const slack = yield* SlackNative;

  return Effect.fn("NativeSlack.decide")(function* (
    owner: Member,
    input: SlackNativeInput
  ) {
    const loaded = yield* slack
      .evidence(owner, input)
      .pipe(Effect.timeoutOption("10 seconds"), Effect.map(Option.flatten));
    if (Option.isNone(loaded)) {
      return { _tag: "ExecutionBlocked", reason: "access_revoked" } as const;
    }
    const evidence = boundedEvidence(input, loaded.value);
    const [first] = evidence;
    if (first === undefined) {
      return { _tag: "NoAction", reason: "empty" } as const;
    }
    if (input.recipe === "forward") {
      return first.text.trim() === ""
        ? ({ _tag: "NoAction", reason: "empty" } as const)
        : ({
            _tag: "SlackResult",
            text: first.text,
            sources: [first.source],
          } as const);
    }
    const judged = yield* slack
      .decide(owner, input, evidence)
      .pipe(
        Effect.timeoutOption("20 seconds"),
        Effect.withSpan("NativeSlack.decideModel", { captureStackTrace: false })
      );
    return Option.isNone(judged)
      ? ({ _tag: "ExecutionBlocked", reason: "model_unavailable" } as const)
      : validate(judged.value, evidence, input.requestedModel);
  });
});
