import type { RunRow } from "@avazal/agents/repositories/run-rows";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type {
  NativeDelivery,
  SlackDestination,
} from "@avazal/schema/ambient/triggers/native-slack";
import type { Member } from "@avazal/schema/principal";
import { Clock, Duration, Effect, Option } from "effect";
import { SlackNative } from "../../ports/slack-native";

const MAX_ATTEMPTS = 3;
const RETRY_WINDOW = Duration.toMillis("5 minutes");

export const makeSend = Effect.gen(function* () {
  const slack = yield* SlackNative;

  return Effect.fn("NativeSlack.send")(function* (
    row: Pick<RunRow, "id" | "createdAt">,
    owner: Member,
    destination: SlackDestination,
    text: string,
    attempts: number
  ): Effect.fn.Return<NativeDelivery> {
    const before = yield* Clock.currentTimeMillis;
    if (attempts > 1 && before > row.createdAt.getTime() + RETRY_WINDOW) {
      return { _tag: "Failed", reason: "retry_exhausted" };
    }
    const key = row.id as AgentRunId;
    const tried = yield* slack.send(owner, destination, key, text).pipe(
      Effect.timeoutOption("15 seconds"),
      Effect.tap((outcome) =>
        Effect.annotateCurrentSpan(
          "slack.send_outcome",
          Option.isSome(outcome) ? outcome.value._tag : "Timeout"
        )
      ),
      Effect.withSpan("NativeSlack.sendProvider", { captureStackTrace: false })
    );
    if (Option.isNone(tried) || tried.value._tag === "Uncertain") {
      return { _tag: "Uncertain", reason: "send_unconfirmed" };
    }
    const result = tried.value;
    if (result._tag === "Accepted") {
      return { _tag: "Delivered", receipt: { ...result.receipt, key } };
    }
    if (result._tag === "Rejected") {
      return { _tag: "Failed", reason: "rejected" };
    }
    const at = yield* Clock.currentTimeMillis;
    const next = at + Math.max(1000, result.retryAfterMs);
    return Number.isFinite(next) &&
      attempts < MAX_ATTEMPTS &&
      next <= row.createdAt.getTime() + RETRY_WINDOW
      ? {
          _tag: "RetryableFailure",
          reason: "throttled",
          nextAttemptAt: new Date(next),
        }
      : { _tag: "Failed", reason: "retry_exhausted" };
  });
});
