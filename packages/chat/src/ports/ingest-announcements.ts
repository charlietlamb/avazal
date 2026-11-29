import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { LinksShared } from "@avazal/schema/slack/links";
import { Context, type Effect, Schema } from "effect";
import type { IncomingMessage } from "../domain/changes";

export const HomeOpened = Schema.TaggedStruct("HomeOpened", {
  workspaceExternalId: ExternalId,
  userExternalId: ExternalId,
  tab: Schema.Literal("home", "messages"),
});
export type HomeOpened = typeof HomeOpened.Type;

export const AppLinksShared = Schema.TaggedStruct("LinksShared", {
  workspaceExternalId: ExternalId,
  ...LinksShared.fields,
});
export type AppLinksShared = typeof AppLinksShared.Type;

export const DirectMessaged = Schema.TaggedStruct("DirectMessaged", {
  workspaceExternalId: ExternalId,
  userExternalId: ExternalId,
  channel: ExternalId,
  ts: ExternalId,
  text: Schema.String,
});
export type DirectMessaged = typeof DirectMessaged.Type;

export const AppEvent = Schema.Union(
  HomeOpened,
  AppLinksShared,
  DirectMessaged
);
export type AppEvent = typeof AppEvent.Type;

interface Place {
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export interface Arrived extends Place {
  readonly _tag: "Arrived";
  readonly conversationId: ConversationId;
  readonly message: IncomingMessage;
}

export interface Reacted extends Place {
  readonly _tag: "Reacted";
  readonly added: boolean;
  readonly conversationId: ConversationId;
  readonly emoji: string;
  readonly memberExternalId: ExternalId;
  readonly messageId: ExternalId;
}

export interface Announced extends Place {
  readonly _tag: "AppEvent";
  readonly event: AppEvent;
}

export type Announcement = Arrived | Reacted | Announced;

export class IngestAnnouncements extends Context.Tag(
  "@avazal/chat/IngestAnnouncements"
)<
  IngestAnnouncements,
  {
    readonly announce: (
      announcements: readonly Announcement[]
    ) => Effect.Effect<void>;
  }
>() {}
