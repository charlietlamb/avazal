import { Effect } from "effect";
import type { RunRepliesShape } from "../../ports/run-replies";
import type { RunRow } from "../../repositories/run-rows";
import type { SessionClient } from "../harness";
import { harnessError } from "../harness-error";

export const mirrorClient = (
  row: RunRow,
  replies: RunRepliesShape
): SessionClient => ({
  send: (_externalId, message) =>
    replies
      .ask(row, message.text)
      .pipe(
        Effect.mapError((error) => harnessError(error.reason, error.message))
      ),
});
