import { Schema } from "effect";
import {
  ConversationId,
  SlackMessageId,
  SlackThreadRootId,
} from "../../chat/ids";
import { TriggerId } from "./trigger-id";

export const SlackMessage = Schema.TaggedStruct("SlackMessage", {
  occurredAt: Schema.Date,
  conversationId: ConversationId,
  messageId: SlackMessageId,
  threadRootId: SlackThreadRootId,
});

export type SlackMessage = typeof SlackMessage.Type;

const ScheduleWindow = Schema.TaggedStruct("ScheduleWindow", {
  ruleId: TriggerId,
  since: Schema.Date,
  occurredAt: Schema.Date,
});

export const GitHubMerge = Schema.TaggedStruct("GitHubMerge", {
  occurredAt: Schema.Date,
  installationId: Schema.Int.pipe(Schema.positive()),
  repositoryId: Schema.Int.pipe(Schema.positive()),
  pullRequestId: Schema.Int.pipe(Schema.positive()),
  mergeSha: Schema.NonEmptyString,
  baseRef: Schema.NonEmptyString,
});

export type GitHubMerge = typeof GitHubMerge.Type;

export const NativeEvent = Schema.Union(
  SlackMessage,
  ScheduleWindow,
  GitHubMerge
);
export type NativeEvent = typeof NativeEvent.Type;

export const nativeEventKey = (event: NativeEvent): string => {
  switch (event._tag) {
    case "SlackMessage":
      return JSON.stringify([
        event._tag,
        event.conversationId,
        event.messageId,
      ]);
    case "ScheduleWindow":
      return JSON.stringify([
        event._tag,
        event.ruleId,
        event.occurredAt.getTime(),
      ]);
    case "GitHubMerge":
      return JSON.stringify([
        event._tag,
        event.installationId,
        event.repositoryId,
        event.pullRequestId,
        event.mergeSha,
      ]);
    default:
      return event satisfies never;
  }
};

export const SlackRunEvent = Schema.Union(
  SlackMessage,
  ScheduleWindow,
  Schema.TaggedStruct("Preview", {
    occurredAt: Schema.Date,
    since: Schema.Date,
  })
);
