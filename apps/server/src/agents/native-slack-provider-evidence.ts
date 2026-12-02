import type {
  SlackEvidence,
  SlackNativeInput,
} from "@avazal/schema/ambient/triggers/native-slack";
import { SlackMessageId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { Member } from "@avazal/schema/principal";
import { messageFields } from "@avazal/slack/mapping/history/from-history";
import { isTs } from "@avazal/slack/mapping/ts";
import type { SlackMessage } from "@avazal/slack/schemas/messages/message";
import { MessagePage } from "@avazal/slack/schemas/responses";
import type { SlackWireShape } from "@avazal/slack/transport/wire";
import { Effect, Option } from "effect";
import type { NativeSlackAccess } from "./native-slack-provider-access";

const MAX_ITEMS = 40;
const HISTORY_LIMIT = 15;
const MAX_TEXT = 3000;
type Event = SlackNativeInput["event"];

const evidenceOf = (
  conversationId: SlackEvidence["source"]["conversationId"],
  message: SlackMessage
): readonly SlackEvidence[] => {
  if (!isTs(message.ts) || message.hidden === true) {
    return [];
  }
  const messageId = SlackMessageId.make(message.ts);
  const { kind, restricted, content, sentAt } = messageFields(
    messageId,
    message
  );
  if (
    kind === "system" ||
    restricted !== null ||
    !Number.isFinite(sentAt.getTime())
  ) {
    return [];
  }
  return [
    {
      source: { conversationId, messageId },
      text: plainText(content).slice(0, MAX_TEXT),
      occurredAt: sentAt,
    },
  ];
};

const matchesEvent = (
  event: Extract<Event, { _tag: "SlackMessage" }>,
  message: SlackMessage
) =>
  message.ts === event.messageId &&
  (message.thread_ts ?? message.ts) === event.threadRootId;

const tsOf = (millis: number) => (millis / 1000).toFixed(3);

const windowBounds = (since: Date, until: Date) => ({
  oldest: tsOf(since.getTime()),
  latest: `${tsOf(until.getTime() - 1)}999`,
  inclusive: true,
});

export const makeNativeSlackEvidence = (
  access: NativeSlackAccess,
  wire: SlackWireShape
) =>
  Effect.fn("NativeSlackProvider.evidence")(
    function* (owner: Member, input: SlackNativeInput) {
      const { event } = input;
      const readable = yield* access.readable(owner, input);
      if (Option.isNone(readable)) {
        return Option.none();
      }
      const { caller, channels } = readable.value;
      if (event._tag === "SlackMessage") {
        const [channel] = channels;
        if (
          channel === undefined ||
          !isTs(event.messageId) ||
          !isTs(event.threadRootId)
        ) {
          return Option.none();
        }
        const bounds = {
          channel: channel.channelId,
          oldest: event.messageId,
          latest: event.messageId,
          inclusive: true,
        };
        const page = yield* event.threadRootId === event.messageId
          ? wire.call(
              "conversations.history",
              { ...bounds, limit: 1 },
              MessagePage,
              caller
            )
          : wire.call(
              "conversations.replies",
              { ...bounds, ts: event.threadRootId, limit: 2 },
              MessagePage,
              caller
            );
        const found = page.messages.find((message) =>
          matchesEvent(event, message)
        );
        return Option.some(
          found === undefined ? [] : evidenceOf(channel.conversationId, found)
        );
      }
      if (
        !(
          Number.isFinite(event.since.getTime()) &&
          Number.isFinite(event.occurredAt.getTime())
        ) ||
        event.since > event.occurredAt
      ) {
        return Option.none();
      }
      if (event.since.getTime() === event.occurredAt.getTime()) {
        return Option.some([]);
      }
      const pages = yield* Effect.forEach(
        channels,
        ({ channelId, conversationId }) =>
          wire
            .call(
              "conversations.history",
              {
                channel: channelId,
                ...windowBounds(event.since, event.occurredAt),
                limit: HISTORY_LIMIT,
              },
              MessagePage,
              caller
            )
            .pipe(
              Effect.map(({ messages }) =>
                messages.flatMap((message) =>
                  evidenceOf(conversationId, message)
                )
              )
            ),
        { concurrency: 4 }
      );
      return Option.some(
        pages
          .flat()
          .filter(
            ({ occurredAt }) =>
              occurredAt >= event.since && occurredAt < event.occurredAt
          )
          .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
          .slice(0, MAX_ITEMS)
      );
    },
    Effect.catchAll(() => Effect.succeedNone)
  );
