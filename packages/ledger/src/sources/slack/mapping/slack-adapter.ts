import { Effect, Either, Option, Schema } from "effect";
import {
  type MappedEvent,
  MappedEvents,
  MappingFailed,
  type SourceAdapterShape,
} from "../../source-adapter";
import { slackV0 } from "../door/slack-scheme";
import {
  decodeSlackEvent,
  MessageCore,
  type SlackEvent,
} from "../events/slack-events";
import { type ChannelRecord, StoredSlack } from "../events/stored-slack";
import { deployOf } from "./deploy-mapping";
import { editOf } from "./edit-mapping";
import { postOf } from "./message-mapping";
import type { People } from "./message-people";

const POSTED_SUBTYPES = new Set([
  undefined,
  "bot_message",
  "thread_broadcast",
  "file_share",
  "me_message",
]);

export const isPosted = (subtype: string | undefined) =>
  POSTED_SUBTYPES.has(subtype);

const decodeStored = Schema.decodeUnknownEither(StoredSlack);
const decodeCore = Schema.decodeUnknownOption(MessageCore);
const decodeOutputs = Schema.decodeUnknown(MappedEvents);

const failed = (reason: string) => new MappingFailed({ reason });

const ofEvent = (channel: ChannelRecord, event: SlackEvent, people: People) => {
  if (event.type !== "message") {
    return [];
  }
  if (event.subtype === "message_changed") {
    const { message } = event;
    const edited =
      message === undefined || message.subtype === "tombstone"
        ? undefined
        : editOf(channel, message, event.previous_message, people, event.ts);
    return message === undefined || edited === undefined
      ? []
      : [edited, ...deployOf(channel, message, edited, event.previous_message)];
  }
  return isPosted(event.subtype) ? postsOf(channel, event, people) : [];
};

const postsOf = (
  channel: ChannelRecord,
  message: MessageCore,
  people: People
) => {
  const posted = postOf(channel, message, people);
  return [posted, ...deployOf(channel, message, posted)];
};

const ofPage = (
  channel: ChannelRecord,
  messages: readonly unknown[],
  people: People
) =>
  messages.flatMap((raw) =>
    Option.match(decodeCore(raw), {
      onNone: () => [],
      onSome: (message) =>
        isPosted(message.subtype) ? postsOf(channel, message, people) : [],
    })
  );

export const slackAdapter: SourceAdapterShape = {
  basis: "slack",
  keptHeaders: [],
  mappable: false,
  scheme: slackV0,
  map: (delivery) =>
    Effect.gen(function* () {
      const stored = decodeStored(delivery.body);
      if (Either.isLeft(stored)) {
        return yield* failed("The stored Slack delivery is malformed");
      }
      const { right } = stored;
      const outputs =
        right.kind === "page"
          ? ofPage(right.channel, right.messages, right.people ?? {})
          : Option.match(decodeSlackEvent(right.event), {
              onNone: () => [],
              onSome: (event) =>
                ofEvent(right.channel, event, right.people ?? {}),
            });
      return yield* decodeOutputs(outputs).pipe(
        Effect.mapError(() => failed("A mapped Slack event is not valid")),
        Effect.map((mapped): readonly MappedEvent[] => mapped)
      );
    }),
};
