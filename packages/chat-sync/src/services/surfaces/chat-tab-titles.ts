import type { ChatChange } from "@avazal/chat/domain/changes";
import type { Rejected } from "@avazal/chat/domain/errors";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatSurfaceReads } from "@avazal/chat/repositories/surfaces/surfaces";
import type {
  ChatAccountId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { TabTitles } from "@avazal/schema/chat/surfaces";
import type { Session } from "@avazal/schema/principal";
import {
  Cache,
  Context,
  Duration,
  Effect,
  Equal,
  Hash,
  Layer,
  Option,
} from "effect";
import {
  type ConversationWriter,
  WriteContext,
  type WriteNotFound,
} from "../writes/write-context";

const TITLE_TTL = Duration.hours(1);
const TITLE_CAPACITY = 5000;
const TITLE_CONCURRENCY = 4;

class TitleKey implements Equal.Equal {
  readonly fetch: Effect.Effect<string | null, Rejected>;
  readonly fileId: ExternalId;
  readonly accountId: ChatAccountId;

  constructor(
    accountId: ChatAccountId,
    fileId: ExternalId,
    fetch: Effect.Effect<string | null, Rejected>
  ) {
    this.accountId = accountId;
    this.fileId = fileId;
    this.fetch = fetch;
  }

  [Equal.symbol](that: Equal.Equal): boolean {
    return (
      that instanceof TitleKey &&
      that.accountId === this.accountId &&
      that.fileId === this.fileId
    );
  }

  [Hash.symbol](): number {
    return Hash.string(`${this.accountId}:${this.fileId}`);
  }
}

export interface ChatTabTitlesShape {
  readonly titles: (
    session: Session,
    conversationId: ConversationId,
    fileIds: readonly ExternalId[]
  ) => Effect.Effect<TabTitles, WriteNotFound>;
}

export class ChatTabTitles extends Context.Tag(
  "@avazal/chat-sync/ChatTabTitles"
)<ChatTabTitles, ChatTabTitlesShape>() {}

const titleIn = (fileId: ExternalId, changes: readonly ChatChange[]) => {
  for (const change of changes) {
    if (change._tag === "FileUpserted" && change.file.id === fileId) {
      const title = change.file.title?.trim() || change.file.name.trim();
      return title === "" || title === fileId ? null : title;
    }
  }
  return null;
};

const offersTitles = (writer: ConversationWriter) =>
  writer.capabilities.canvases || writer.capabilities.lists;

export const ChatTabTitlesLive = Layer.effect(
  ChatTabTitles,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const reads = yield* ChatReads;
    const surfaceReads = yield* ChatSurfaceReads;
    const store = yield* ChatStore;
    const cache = yield* Cache.make({
      capacity: TITLE_CAPACITY,
      lookup: (key: TitleKey) => key.fetch,
      timeToLive: TITLE_TTL,
    });

    const refresh = (writer: ConversationWriter, fileId: ExternalId) =>
      Effect.gen(function* () {
        const page = yield* writer.run((chat) => chat.fileInfo(fileId));
        if (page.changes.length > 0) {
          yield* store.apply(writer.workspaceId, page.changes);
        }
        return titleIn(fileId, page.changes);
      });

    const tabFileIds = (session: Session, conversationId: ConversationId) =>
      Effect.map(reads.conversation(session, conversationId), (detail) =>
        Option.match(detail, {
          onNone: () => new Set<string>(),
          onSome: ({ conversation }) =>
            new Set(
              conversation.tabs.flatMap((tab) =>
                tab.fileId === null ? [] : [tab.fileId]
              )
            ),
        })
      );

    const titles = Effect.fn("ChatTabTitles.titles")(function* (
      session: Session,
      conversationId: ConversationId,
      fileIds: readonly ExternalId[]
    ) {
      const writer = yield* context.inConversation(session, conversationId);
      if (!offersTitles(writer)) {
        return {};
      }
      const wanted = [...new Set(fileIds)];
      const tabs = yield* tabFileIds(session, conversationId);
      const stored = yield* surfaceReads.fileTitles(
        writer.workspaceId,
        wanted.filter((fileId) => tabs.has(fileId))
      );
      const resolved = yield* Effect.forEach(
        wanted,
        (fileId) => {
          const key = new TitleKey(
            writer.viewer.accountId,
            fileId,
            refresh(writer, fileId)
          );
          const fetched = cache
            .get(key)
            .pipe(
              Effect.tapError((error) =>
                Effect.zipRight(
                  cache.invalidate(key),
                  Effect.logWarning("chat tab title fetch failed").pipe(
                    Effect.annotateLogs({ fileId, reason: error.reason })
                  )
                )
              )
            );
          const known = stored.get(fileId);
          if (known !== undefined) {
            return Effect.as(Effect.forkDaemon(Effect.ignore(fetched)), [
              fileId,
              known,
            ] as const);
          }
          return fetched.pipe(
            Effect.orElseSucceed(() => null),
            Effect.map((title) => [fileId, title] as const)
          );
        },
        { concurrency: TITLE_CONCURRENCY }
      );
      return Object.fromEntries(resolved);
    });

    return ChatTabTitles.of({ titles });
  })
);
