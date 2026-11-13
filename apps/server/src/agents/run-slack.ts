import { RunReplies, ThreadReply } from "@avazal/agents/ports/run-replies";
import { type RunRow, viewOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { AuthConfig } from "@avazal/auth/config";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { picturePath } from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { AgentRejected } from "@avazal/schema/agents/runs/errors";
import { isFinal } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { runCard } from "@avazal/schema/agents/runs/run-card";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { type Agent, AgentId } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";

const decodeReply = Schema.decodeUnknownOption(ThreadReply);

const agentFor = (
  run: RunView,
  conversationId: ConversationId,
  origin: string
): Agent => {
  const info = HARNESS_INFO[run.harness];
  return {
    agentId: AgentId.make(run.id),
    credential: "api_key",
    name: info.name,
    scopes: ["chat:write"],
    identity: {
      persona: {
        name: info.name,
        handle: run.harness,
        avatarUrl: new URL(picturePath(info.picture), origin).href,
        instructions: "",
      },
      reach: { _tag: "Channels", conversationIds: [conversationId] },
      audience: "owner",
    },
  };
};

export const RunSlackLive = Layer.effect(
  RunReplies,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const writes = yield* ChatWrites;
    const db = yield* Database;
    const { url } = yield* AuthConfig;
    const rendered = new Map<string, string>();

    const nameOf = (userId: string) =>
      Effect.promise(() =>
        db
          .select({ name: user.name })
          .from(user)
          .where(eq(user.id, userId))
          .limit(1)
      ).pipe(Effect.map(([found]) => found?.name ?? "a teammate"));

    const sync = Effect.fn("RunSlack.sync")(function* (row: RunRow) {
      const run = viewOf(row);
      const source = run.source;
      if (!run.bound || source._tag !== "ChatThread") {
        return;
      }
      const transcript = foldAll(
        emptyTranscript,
        yield* store.events(row.organizationId, row.id, 0)
      );
      const content = runCard({
        by: yield* nameOf(row.requesterUserId),
        externalUrl: run.externalUrl,
        harness: run.harness,
        runUrl: new URL(`/agents?run=${run.id}`, url).href,
        target: run.target,
        title: run.title,
        transcript,
      });
      const fingerprint = JSON.stringify(content);
      if (rendered.get(run.id) === fingerprint) {
        return;
      }
      const requester = {
        organizationId: row.organizationId,
        userId: row.requesterUserId,
      };
      const asAgent = {
        ...requester,
        agent: agentFor(run, source.conversationId, url),
      };
      const reply = decodeReply(row.reply);
      if (Option.isSome(reply)) {
        yield* writes.edit(
          reply.value.asAgent ? asAgent : requester,
          {
            conversationId: source.conversationId,
            messageId: ExternalId.make(reply.value.messageId),
          },
          content
        );
      } else {
        const request = {
          content,
          threadRootId: source.threadRootId,
          broadcast: false,
          fileIds: [],
        };
        const posted = yield* writes
          .send(asAgent, source.conversationId, request)
          .pipe(
            Effect.map((message) => ({ messageId: message.id, asAgent: true })),
            Effect.tapError((error) =>
              Effect.logInfo("posting the run card as the agent failed", error)
            ),
            Effect.orElse(() =>
              writes.send(requester, source.conversationId, request).pipe(
                Effect.map((message) => ({
                  messageId: message.id,
                  asAgent: false,
                }))
              )
            )
          );
        yield* store.reply(row.id, posted);
      }
      if (isFinal(transcript.state)) {
        rendered.delete(run.id);
      } else {
        rendered.set(run.id, fingerprint);
      }
    });

    const refresh = (runId: string) =>
      store.row(runId).pipe(
        Effect.flatMap(
          Option.match({ onNone: () => Effect.void, onSome: sync })
        ),
        Effect.catchAll((error) =>
          Effect.logWarning("the run card in Slack did not update", error)
        ),
        Effect.annotateLogs({ runId })
      );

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

    return RunReplies.of({ ask, refresh });
  })
);
