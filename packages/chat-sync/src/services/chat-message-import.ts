import type { ChatChange } from "@avazal/chat/changes";
import { ChatLookups } from "@avazal/chat/chat-lookups";
import { ChatStore } from "@avazal/chat/chat-store";
import { Rejected } from "@avazal/chat/errors";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "@avazal/schema/chat-message-import";
import type { Session } from "@avazal/schema/principal";
import { historyChanges } from "@avazal/slack/from-history";
import { SlackMessage } from "@avazal/slack/message";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { historyCutoff, pastCutoff } from "./backfill";
import { type BackfillPlanItem, BackfillStore } from "./backfill-store";
import { MemberResolve } from "./member-resolve";
import { SyncStore } from "./sync-store";
import {
  WriteContext,
  type WriteError,
  type WriteNotFound,
  type Writer,
} from "./write-context";

const decodeMessage = Schema.decodeUnknownOption(SlackMessage);

const FORWARD_OVERLAP = Duration.minutes(5);
const CLOCK_SKEW = Duration.minutes(5);
const MILLIS_PER_SECOND = 1000;

const notAfter = (message: SlackMessage, latestMillis: number) =>
  [message.ts, message.edited?.ts].every(
    (ts) => ts === undefined || Number(ts) * MILLIS_PER_SECOND <= latestMillis
  );

const trustedImport = (
  message: SlackMessage,
  memberId: string,
  liveSince: Option.Option<Date>
) =>
  message.user === memberId ||
  Option.match(liveSince, {
    onNone: () => true,
    onSome: (since) => Number(message.ts) * MILLIS_PER_SECOND < since.getTime(),
  });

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
  if (item.claimed) {
    return "claimed" as const;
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
    const members = yield* MemberResolve;
    const backfills = yield* BackfillStore;
    const syncStore = yield* SyncStore;

    const plan = (session: Session, workspaceId: ChatWorkspaceId) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        yield* backfills.heartbeat(writer.viewer.accountId);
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

    const recordPage = (
      writer: Writer,
      conversationId: ConversationId,
      batch: MessageImportBatch,
      backfill: NonNullable<MessageImportBatch["backfill"]>,
      page: {
        readonly messages: readonly SlackMessage[];
        readonly changes: readonly ChatChange[];
      }
    ) =>
      Effect.gen(function* () {
        const cutoff = yield* historyCutoff(writer.viewer.workspace);
        const boundary = backfill.hasMore
          ? Option.map(oldestTs(page.messages), ExternalId.make)
          : Option.none<ExternalId>();
        return yield* backfills.record({
          conversation: {
            id: conversationId,
            externalId: batch.conversationId,
            workspaceId: writer.workspaceId,
            accountId: writer.viewer.accountId,
          },
          organizationId: writer.viewer.workspace.organizationId,
          next: boundary,
          cutoff: Option.isSome(boundary) && pastCutoff(page.changes, cutoff),
          takeOver: backfill.takeOver === true,
        });
      });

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
        yield* backfills.heartbeat(writer.viewer.accountId);
        const known = yield* lookups.conversationIds(writer.viewer.accountId, [
          batch.conversationId,
        ]);
        const conversationId = known.get(batch.conversationId);
        if (conversationId === undefined) {
          return yield* new Rejected({
            reason: "You are not a member of that channel",
          });
        }
        if (
          !(yield* syncStore.importable(
            writer.workspaceId,
            batch.conversationId
          ))
        ) {
          return yield* new Rejected({
            reason: "History import is off for that channel",
          });
        }
        const latestAllowed =
          (yield* Clock.currentTimeMillis) + Duration.toMillis(CLOCK_SKEW);
        const messages = batch.messages.flatMap((raw) =>
          Option.match(decodeMessage(raw), {
            onNone: () => [],
            onSome: (message) =>
              notAfter(message, latestAllowed) ? [message] : [],
          })
        );
        const liveSince = yield* lookups.liveSince(
          writer.workspaceId,
          conversationId
        );
        const trusted = messages.filter((message) =>
          trustedImport(message, writer.viewer.memberId, liveSince)
        );
        const stored = yield* lookups.storedMessageIds(
          conversationId,
          trusted.map((message) => ExternalId.make(message.ts))
        );
        const unseen = trusted.filter((message) => !stored.has(message.ts));
        const changes = historyChanges(batch.conversationId, unseen);
        if (changes.length > 0) {
          yield* store.apply(writer.workspaceId, changes);
        }
        const next =
          batch.backfill === undefined
            ? Option.none<ExternalId>()
            : yield* recordPage(writer, conversationId, batch, batch.backfill, {
                messages,
                changes: historyChanges(batch.conversationId, messages),
              });
        yield* members.afterApply(writer.workspaceId, changes);
        return {
          applied: unseen.length,
          skipped: batch.messages.length - unseen.length,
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
