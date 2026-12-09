import type {
  MessageKind,
  Restriction,
  SystemEvent,
} from "@avazal/schema/chat/messages/message";
import { unescapeMrkdwn } from "@avazal/search/text/slack";
import { Option, Schema } from "effect";
import type { SlackMessage } from "../../schemas/messages/message";
import { toId, toIds } from "../ids";
import { epochSecondsToDate } from "../ts";

export interface SubtypeMeaning {
  readonly kind: MessageKind;
  readonly restricted: Restriction | null;
  readonly system: SystemEvent | null;
}

type Reading = (message: SlackMessage) => SubtypeMeaning;

const Room = Schema.Struct({
  date_start: Schema.Number,
  date_end: Schema.optional(Schema.Number),
  participant_history: Schema.optional(Schema.Array(Schema.String)),
  participants: Schema.optional(Schema.Array(Schema.String)),
});
const decodeRoom = Schema.decodeUnknownOption(Room);

const CONTENT: SubtypeMeaning = {
  kind: "message",
  restricted: null,
  system: null,
};

const unknown = (subtype: string): SubtypeMeaning => ({
  ...CONTENT,
  kind: "system",
  system: { _tag: "unknown", subtype },
});

const system =
  (read: (message: SlackMessage) => SystemEvent | null): Reading =>
  (message) => {
    const event = read(message);
    return event === null
      ? unknown(message.subtype ?? "")
      : { ...CONTENT, kind: "system", system: event };
  };

const content: Reading = () => CONTENT;

const joined = system((message) => {
  const memberId = toId(message.user);
  return memberId === null
    ? null
    : { _tag: "joined", memberId, inviterId: toId(message.inviter) };
});

const left = system((message) => {
  const memberId = toId(message.user);
  return memberId === null ? null : { _tag: "left", memberId };
});

const topic = system((message) => ({
  _tag: "topic",
  topic: unescapeMrkdwn(message.topic ?? ""),
}));

const purpose = system((message) => ({
  _tag: "purpose",
  purpose: unescapeMrkdwn(message.purpose ?? ""),
}));

const renamed = system((message) => ({
  _tag: "renamed",
  oldName: unescapeMrkdwn(message.old_name ?? ""),
  name: unescapeMrkdwn(message.name ?? ""),
}));

const fixed = (event: SystemEvent): Reading => system(() => event);

const huddle = system((message) =>
  decodeRoom(message.room).pipe(
    Option.map(
      (room): SystemEvent => ({
        _tag: "huddle",
        startedAt: epochSecondsToDate(room.date_start),
        endedAt:
          room.date_end === undefined || room.date_end === 0
            ? null
            : epochSecondsToDate(room.date_end),
        memberIds: toIds(room.participant_history ?? room.participants ?? []),
      })
    ),
    Option.getOrNull
  )
);

const READINGS: ReadonlyMap<string, Reading> = new Map(
  Object.entries<Reading>({
    "": content,
    bot_message: content,
    thread_broadcast: content,
    file_share: content,
    me_message: () => ({ ...CONTENT, kind: "me" }),
    ekm_access_denied: () => ({ ...CONTENT, restricted: "ekm" }),
    channel_join: joined,
    group_join: joined,
    channel_leave: left,
    group_leave: left,
    channel_topic: topic,
    group_topic: topic,
    channel_purpose: purpose,
    group_purpose: purpose,
    channel_name: renamed,
    group_name: renamed,
    channel_archive: fixed({ _tag: "archived" }),
    group_archive: fixed({ _tag: "archived" }),
    channel_unarchive: fixed({ _tag: "unarchived" }),
    group_unarchive: fixed({ _tag: "unarchived" }),
    unpinned_item: fixed({ _tag: "unpinned" }),
    channel_convert_to_private: fixed({ _tag: "converted", to: "private" }),
    channel_convert_to_public: fixed({ _tag: "converted", to: "public" }),
    channel_posting_permissions: fixed({ _tag: "posting" }),
    tombstone: fixed({ _tag: "tombstone" }),
    pinned_item: fixed({ _tag: "pinned", messageId: null }),
    huddle_thread: huddle,
  })
);

export const readSubtype = (message: SlackMessage): SubtypeMeaning => {
  const subtype = message.subtype ?? "";
  const reading = READINGS.get(subtype);
  return reading === undefined ? unknown(subtype) : reading(message);
};
