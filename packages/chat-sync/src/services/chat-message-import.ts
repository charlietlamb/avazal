import { ChatLookups } from "@avazal/chat/chat-lookups";
import { ChatStore } from "@avazal/chat/chat-store";
import { Rejected } from "@avazal/chat/errors";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat-message-import";
import type { Session } from "@avazal/schema/principal";
import { historyChanges } from "@avazal/slack/from-history";
import { SlackMessage } from "@avazal/slack/message";
import { Context, Duration, Effect, Layer, Option, Schema } from "effect";
import { backfillCutoff, backfillDays, pastCutoff } from "./backfill";
import { type BackfillPlanItem, BackfillStore } from "./backfill-store";
import { ChatJobs } from "./chat-jobs";
import {
  WriteContext,
  type WriteError,
  type WriteNotFound,
} from "./write-context";

const decodeMessage = Schema.decodeUnknownOption(SlackMessage);
const toExternalId = Schema.decodeSync(ExternalId);

const FORWARD_OVERLAP = Duration.minutes(5);

const tsOf = (millis: number) =>
  ExternalId.make(`${Math.floor(millis / 1000)}.000000`);

const forwardMark = (item: BackfillPlanItem) =>
  Option.orElse(item.latest, () =>
    Option.map(item.progressAt, (at) =>
      tsOf(at.getTime() - Duration.toMillis(FORWARD_OVERLAP))
    )
  );

const backfillOf = (item: BackfillPlanItem) => {
  if (item.completed) {
    return "complete" as const;
  }
  return Option.isSome(item.progressAt)
    ? ("partial" as const)
    : ("fresh" as const);
};

const oldestTs = (messages: readonly SlackMessage[]) =>
  Option.fromNullable(
    messages.reduce<string | undefined>(
      (oldest, message) =>
        oldest === undefined || Number(message.ts) < Number(oldest)
          ? message.ts
          : oldest,
      undefined
    )
  );

export class ChatMessageImport extends Context.Tag(
  "@avazal/chat-sync/ChatMessageImport"
)<
  ChatMessageImport,
  {
    readonly importBatch: (
      session: Session,
      workspaceId: ChatWorkspaceId,
      batch: MessageImportBatch
    ) => Effect.Effect<MessageImported, WriteError>;
    readonly plan: (
      session: Session,
      workspaceId: ChatWorkspaceId
    ) => Effect.Effect<ImportPlan, WriteNotFound>;
  }
>() {}

export const ChatMessageImportLive = Layer.effect(
  ChatMessageImport,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const lookups = yield* ChatLookups;
    const store = yield* ChatStore;
    const jobs = yield* ChatJobs;
    const backfills = yield* BackfillStore;
    const defaultDays = yield* backfillDays;

    const plan = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const items = yield* backfills.plan(
          writer.workspaceId,
          writer.viewer.accountId
        );
        return {
          memberId: writer.viewer.memberId,
          conversations: items.map((item) => ({
            conversationId: item.conversation.externalId,
            direct: item.direct,
            backfill: backfillOf(item),
            before: Option.getOrNull(item.before),
            latest: Option.getOrNull(forwardMark(item)),
          })),
        };
      }).pipe(
        Effect.withSpan("ChatMessageImport.plan", {
          attributes: { workspaceId },
        })
      );

    const importBatch = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      batch: MessageImportBatch
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        if (batch.memberId !== writer.viewer.memberId) {
          return yield* new Rejected({
            reason: "This browser is signed in to a different Slack account",
          });
        }
        const known = yield* lookups.conversationIds(writer.viewer.accountId, [
          batch.conversationId,
        ]);
        const conversationId = known.get(batch.conversationId);
        if (conversationId === undefined) {
          return yield* new Rejected({
            reason: "You are not a member of that channel",
          });
        }
        const messages = batch.messages.flatMap((raw) =>
          Option.match(decodeMessage(raw), {
            onNone: () => [],
            onSome: (message) => [message],
          })
        );
        const changes = historyChanges(batch.conversationId, messages);
        if (changes.length > 0) {
          yield* store.apply(writer.workspaceId, changes);
        }
        let next = Option.none<ExternalId>();
        if (batch.backfill !== undefined) {
          const cutoff = yield* backfillCutoff(
            writer.viewer.workspace.retentionDays,
            defaultDays
          );
          next =
            batch.backfill.hasMore && !pastCutoff(changes, cutoff)
              ? Option.map(oldestTs(messages), ExternalId.make)
              : Option.none();
          yield* backfills.record({
            conversation: {
              id: conversationId,
              externalId: batch.conversationId,
              workspaceId: writer.workspaceId,
              accountId: writer.viewer.accountId,
            },
            organizationId: writer.viewer.workspace.organizationId,
            next,
          });
        }
        const authors = [
          ...new Set(
            messages.flatMap((message) =>
              typeof message.user === "string" ? [message.user] : []
            )
          ),
        ];
        if (authors.length > 0) {
          yield* jobs
            .enqueue({
              _tag: "ChatResolveMembers",
              workspaceId: writer.workspaceId,
              memberIds: authors.map((author) => toExternalId(author)),
            })
            .pipe(Effect.ignoreLogged);
        }
        return {
          applied: messages.length,
          skipped: batch.messages.length - messages.length,
          next: Option.getOrNull(next),
        };
      }).pipe(
        Effect.withSpan("ChatMessageImport.importBatch", {
          attributes: { workspaceId, count: batch.messages.length },
        })
      );

    return ChatMessageImport.of({ importBatch, plan });
  })
);
