import { RunReplies } from "@avazal/agents/ports/run-replies";
import type { RunRow } from "@avazal/agents/repositories/run-rows";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { AgentRejected } from "@avazal/schema/agents/runs/errors";
import { Effect, Layer } from "effect";

export const RunSlackLive = Layer.effect(
  RunReplies,
  Effect.gen(function* () {
    const writes = yield* ChatWrites;

    const ask = (row: RunRow, text: string) => {
      const source = row.source;
      if (source._tag !== "ChatThread" || source.agentMemberId === undefined) {
        return Effect.fail(
          new AgentRejected({
            reason: "rejected",
            message: "This run has no Slack thread to reply in.",
          })
        );
      }
      return writes
        .send(
          { organizationId: row.organizationId, userId: row.requesterUserId },
          source.conversationId,
          {
            content: {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [
                    { _tag: "MemberMention", memberId: source.agentMemberId },
                    { _tag: "Text", text: ` ${text}` },
                  ],
                },
              ],
            },
            threadRootId: source.threadRootId,
            broadcast: false,
            fileIds: [],
          }
        )
        .pipe(
          Effect.asVoid,
          Effect.mapError(
            () =>
              new AgentRejected({
                reason: "unavailable",
                message: "Slack did not take the message. Try again.",
              })
          ),
          Effect.withSpan("RunSlack.ask")
        );
    };

    return RunReplies.of({ ask });
  })
);
