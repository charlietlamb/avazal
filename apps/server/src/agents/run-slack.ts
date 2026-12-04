import { type RunRow, viewOf } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { AuthConfig } from "@avazal/auth/config";
import { AgentIdentities } from "@avazal/auth/repositories/agent-identities";
import { ChatWrites } from "@avazal/chat-sync/services/writes/chat-writes";
import { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import {
  type ActingIdentity,
  type AgentIdentity,
  actingOf,
  frontingIdentity,
  harnessIdentityId,
  picturePath,
  reaches,
} from "@avazal/schema/agents/identity";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { runStarted } from "@avazal/schema/agents/runs/run-card";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { type Agent, AgentId } from "@avazal/schema/principal";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { RunReplies, ThreadReply } from "@avazal/triggers/runs/run-replies";
import { Effect, Layer, Option, Schema } from "effect";

const decodeReply = Schema.decodeUnknownOption(ThreadReply);

const harnessIdentity = (
  run: RunView,
  conversationId: ConversationId,
  origin: string
): ActingIdentity => {
  const info = HARNESS_INFO[run.harness];
  return {
    persona: {
      identityId: harnessIdentityId(run.harness),
      name: info.name,
      handle: run.harness,
      avatarUrl: new URL(picturePath(info.picture), origin).href,
      instructions: "",
    },
    reach: { _tag: "Channels", conversationIds: [conversationId] },
    audience: "owner",
    posting: { _tag: "SharedBot" },
    postAsOwnerFallback: false,
  };
};

const agentFor = (
  run: RunView,
  conversationId: ConversationId,
  origin: string,
  fronted: AgentIdentity | undefined
): Agent => {
  const identity =
    fronted !== undefined && reaches(fronted.reach, conversationId)
      ? actingOf(fronted, origin)
      : harnessIdentity(run, conversationId, origin);
  return {
    agentId: AgentId.make(run.id),
    credential: "api_key",
    name: identity.persona.name,
    scopes: ["messages:write", "messages:send"],
    identity,
  };
};

const noThread = () =>
  new AgentRejected({
    reason: "rejected",
    message: "This run has no Slack thread to reply in.",
  });

export const RunSlackLive = Layer.effect(
  RunReplies,
  Effect.gen(function* () {
    const store = yield* RunStore;
    const writes = yield* ChatWrites;
    const identities = yield* AgentIdentities;
    const { url } = yield* AuthConfig;
    const synced = new Set<string>();
    const posting = yield* Effect.makeSemaphore(1);

    const sync = Effect.fn("RunSlack.sync")(function* (row: RunRow) {
      const run = viewOf(row);
      const source = run.source;
      if (!run.bound || source._tag !== "ChatThread" || synced.has(run.id)) {
        return;
      }
      const content = runStarted(
        run.harness,
        new URL(objectUrl(source.conversationId, source.threadRootId, ""), url)
          .href
      );
      const requester = {
        organizationId: row.organizationId,
        userId: row.requesterUserId,
      };
      const fronted = frontingIdentity(
        yield* identities.ownedBy(requester),
        run
      );
      const asAgent = {
        ...requester,
        agent: agentFor(run, source.conversationId, url, fronted),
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
          unfurl: false,
        };
        const posted = yield* writes
          .send(asAgent, source.conversationId, request)
          .pipe(
            Effect.map((message) => ({ messageId: message.id, asAgent: true }))
          );
        yield* store.reply(row.id, posted);
      }
      synced.add(run.id);
    });

    const refresh = (runId: string) =>
      store.row(runId).pipe(
        Effect.flatMap(
          Option.match({ onNone: () => Effect.void, onSome: sync })
        ),
        posting.withPermits(1),
        Effect.catchAll((error) =>
          Effect.logWarning("the run card in Slack did not update", error)
        ),
        Effect.annotateLogs({ runId })
      );

    const askIn = (row: RunRow, text: string) => {
      const source = row.source;
      if (source._tag !== "ChatThread" || source.agentMemberId === undefined) {
        return Effect.fail(noThread());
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

    const ask = (runId: string, text: string) =>
      store.row(runId).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.fail(noThread()),
            onSome: (row) => askIn(row, text),
          })
        )
      );

    return RunReplies.of({ ask, refresh });
  })
);
