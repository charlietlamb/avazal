import type { SessionClient } from "@avazal/harnesses/harness";
import { harnessError } from "@avazal/harnesses/harness-error";
import type { RunRepliesShape } from "@avazal/triggers/runs/run-replies";
import { Effect } from "effect";

export const mirrorClient = (
  runId: string,
  replies: RunRepliesShape
): SessionClient => ({
  send: (_externalId, message) =>
    replies
      .ask(runId, message.text)
      .pipe(
        Effect.mapError((error) => harnessError(error.reason, error.message))
      ),
});
