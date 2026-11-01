import type { Rejected } from "@avazal/chat/errors";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { TabTitles } from "@avazal/schema/chat-surfaces";
import type { Session } from "@avazal/schema/principal";
import { Cache, Context, Duration, Effect, Equal, Hash, Layer } from "effect";
import {
  type ConversationWriter,
  WriteContext,
  type WriteNotFound,
} from "./write-context";

const TITLE_TTL = Duration.hours(1);
const TITLE_CAPACITY = 5000;
const TITLE_CONCURRENCY = 4;

class TitleKey implements Equal.Equal {
  readonly fetch: Effect.Effect<string | null, Rejected>;
  readonly fileId: ExternalId;
  readonly workspaceId: ChatWorkspaceId;

  constructor(
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId,
    fetch: Effect.Effect<string | null, Rejected>
  ) {
    this.workspaceId = workspaceId;
    this.fileId = fileId;
    this.fetch = fetch;
  }

  [Equal.symbol](that: Equal.Equal): boolean {
    return (
      that instanceof TitleKey &&
      that.workspaceId === this.workspaceId &&
      that.fileId === this.fileId
    );
  }

  [Hash.symbol](): number {
    return Hash.string(`${this.workspaceId}:${this.fileId}`);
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

const titleFetch = (writer: ConversationWriter, fileId: ExternalId) =>
  writer.run((chat) =>
    chat.fileTitle === undefined ? Effect.succeed(null) : chat.fileTitle(fileId)
  );

const offersTitles = (writer: ConversationWriter) =>
  writer.capabilities.canvases || writer.capabilities.lists;

export const ChatTabTitlesLive = Layer.effect(
  ChatTabTitles,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const cache = yield* Cache.make({
      capacity: TITLE_CAPACITY,
      lookup: (key: TitleKey) => key.fetch,
      timeToLive: TITLE_TTL,
    });

    const titles = Effect.fn("ChatTabTitles.titles")(function* (
      session: Session,
      conversationId: ConversationId,
      fileIds: readonly ExternalId[]
    ) {
      const writer = yield* context.inConversation(session, conversationId);
      if (!offersTitles(writer)) {
        return {};
      }
      const resolved = yield* Effect.forEach(
        [...new Set(fileIds)],
        (fileId) => {
          const key = new TitleKey(
            writer.workspaceId,
            fileId,
            titleFetch(writer, fileId)
          );
          return cache.get(key).pipe(
            Effect.tapError(() => cache.invalidate(key)),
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
