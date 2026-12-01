import { Option, Schema } from "effect";
import type { Concept } from "../agents/agent-scopes";
import { type ConversationId, ExternalId } from "../chat/ids";
import { isLinearIdentifier } from "../linear/linear";
import type { LinearSourceRef } from "../linear/linear-tasks";
import type { RunPlace } from "../principal";

export const Source = Schema.Literal(
  "avazal",
  "slack",
  "gmail",
  "google-calendar",
  "google-drive",
  "linear",
  "github",
  "contacts"
).annotations({
  identifier: "Source",
  description:
    "Where the object lives. Avazal is the source of its own objects.",
});
export type Source = typeof Source.Type;

export type Target =
  | { readonly _tag: "Conversation"; readonly conversationId: ConversationId }
  | {
      readonly _tag: "ChatMessage";
      readonly conversationId: ConversationId;
      readonly messageId: ExternalId;
    }
  | {
      readonly _tag: "ChatDraft";
      readonly conversationId: ConversationId;
      readonly threadRootId: ExternalId | undefined;
    }
  | {
      readonly _tag: "ChatScheduled";
      readonly conversationId: ConversationId;
      readonly scheduledId: ExternalId;
    }
  | {
      readonly _tag: "ChatFile";
      readonly conversationId: ConversationId;
      readonly fileId: ExternalId;
    }
  | {
      readonly _tag: "ListItem";
      readonly conversationId: ConversationId;
      readonly fileId: ExternalId;
      readonly itemId: ExternalId;
    }
  | { readonly _tag: "LinearIssue"; readonly key: string }
  | { readonly _tag: "LinearList"; readonly ref: LinearSourceRef }
  | {
      readonly _tag: "SlackMember";
      readonly workspaceId: string;
      readonly memberId: ExternalId;
    }
  | { readonly _tag: "Prefixed"; readonly prefix: string; readonly id: string };

const CHAT =
  /^(chcv_[^@/:]+)(?:@([^/:]+))?(?:\/([^/:]+)(?:\/([^/:]+))?)?(?::(draft|scheduled:([^/:]+)))?$/;
const MEMBER = /^(chws_[^@]+)@(.+)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINEAR_LIST = /^linear:(team|view):(.+)$/;
const PREFIX = /^([a-z]+)_/;

const PREFIX_CONCEPTS: Readonly<Record<string, Concept>> = {
  mthr: "messages",
  mmsg: "messages",
  mdrf: "messages",
  mcmp: "messages",
  mout: "messages",
  macc: "messages",
  att: "messages",
  doc: "documents",
  drev: "documents",
  lin: "tasks",
  blnk: "tasks",
  cevt: "events",
  cnt: "people",
  trg: "automations",
  arun: "automations",
  aart: "automations",
  aask: "automations",
};

const external = (value: string) => ExternalId.make(value);

const chatTarget = (match: RegExpExecArray): Option.Option<Target> => {
  const [, conversation, message, file, item, suffix, scheduled] = match;
  const conversationId = conversation as ConversationId;
  if (suffix === "draft" && file === undefined) {
    return Option.some({
      _tag: "ChatDraft",
      conversationId,
      threadRootId: message === undefined ? undefined : external(message),
    });
  }
  if (suffix !== undefined || (message !== undefined && file !== undefined)) {
    return scheduled === undefined ||
      message !== undefined ||
      file !== undefined
      ? Option.none()
      : Option.some({
          _tag: "ChatScheduled",
          conversationId,
          scheduledId: external(scheduled),
        });
  }
  if (file !== undefined) {
    return Option.some(
      item === undefined
        ? { _tag: "ChatFile", conversationId, fileId: external(file) }
        : {
            _tag: "ListItem",
            conversationId,
            fileId: external(file),
            itemId: external(item),
          }
    );
  }
  return Option.some(
    message === undefined
      ? { _tag: "Conversation", conversationId }
      : { _tag: "ChatMessage", conversationId, messageId: external(message) }
  );
};

const linearList = (id: string): Option.Option<LinearSourceRef> => {
  if (id === "linear:mine") {
    return Option.some({ _tag: "LinearMine" });
  }
  const match = LINEAR_LIST.exec(id);
  if (match?.[2] === undefined) {
    return Option.none();
  }
  return Option.some(
    match[1] === "team"
      ? { _tag: "LinearTeam", teamId: match[2] }
      : { _tag: "LinearView", viewId: match[2] }
  );
};

export const parseTarget = (id: string): Option.Option<Target> => {
  const chat = CHAT.exec(id);
  if (chat !== null) {
    return chatTarget(chat);
  }
  const member = MEMBER.exec(id);
  if (member?.[1] !== undefined && member[2] !== undefined) {
    return Option.some({
      _tag: "SlackMember",
      workspaceId: member[1],
      memberId: external(member[2]),
    });
  }
  if (isLinearIdentifier(id) || UUID.test(id)) {
    return Option.some({ _tag: "LinearIssue", key: id });
  }
  const list = linearList(id);
  if (Option.isSome(list)) {
    return Option.some({ _tag: "LinearList", ref: list.value });
  }
  const prefix = PREFIX.exec(id)?.[1];
  return prefix !== undefined && prefix in PREFIX_CONCEPTS
    ? Option.some({ _tag: "Prefixed", prefix, id })
    : Option.none();
};

export const conceptOf = (target: Target): Concept => {
  switch (target._tag) {
    case "ChatFile":
      return "documents";
    case "ListItem":
    case "LinearIssue":
    case "LinearList":
      return "tasks";
    case "SlackMember":
      return "people";
    case "Prefixed":
      return PREFIX_CONCEPTS[target.prefix] ?? "messages";
    default:
      return "messages";
  }
};

export const messageId = (conversationId: string, message: string) =>
  `${conversationId}@${message}`;

export const fileId = (conversationId: string, file: string) =>
  `${conversationId}/${file}`;

export const itemId = (conversationId: string, file: string, item: string) =>
  `${conversationId}/${file}/${item}`;

export const draftId = (conversationId: string, threadRootId?: string | null) =>
  `${threadRootId == null ? conversationId : messageId(conversationId, threadRootId)}:draft`;

export const scheduledId = (conversationId: string, scheduled: string) =>
  `${conversationId}:scheduled:${scheduled}`;

export const memberId = (workspaceId: string, member: string) =>
  `${workspaceId}@${member}`;

export const linearListId = (ref: LinearSourceRef) => {
  switch (ref._tag) {
    case "LinearTeam":
      return `linear:team:${ref.teamId}`;
    case "LinearView":
      return `linear:view:${ref.viewId}`;
    default:
      return "linear:mine";
  }
};

const placeOfTarget = (target: Target): RunPlace => {
  switch (target._tag) {
    case "ChatMessage":
    case "ChatFile":
    case "ListItem":
    case "ChatScheduled":
    case "Conversation":
      return { conversationId: target.conversationId };
    case "ChatDraft":
      return target.threadRootId === undefined
        ? { conversationId: target.conversationId }
        : {
            conversationId: target.conversationId,
            threadRootId: target.threadRootId,
          };
    case "Prefixed":
      return target.prefix === "mthr" ? { threadId: target.id } : {};
    default:
      return {};
  }
};

const PLACE_FIELDS = [
  "id",
  "conversation",
  "target",
  "from",
  "draft",
  "message",
  "list",
  "about",
  "to",
] as const;

const threadPlace = (thread: unknown): readonly RunPlace[] => {
  const target =
    typeof thread === "string" ? parseTarget(thread) : Option.none();
  return Option.isSome(target) && target.value._tag === "ChatMessage"
    ? [
        {
          conversationId: target.value.conversationId,
          threadRootId: target.value.messageId,
        },
      ]
    : [];
};

const PLACE_KEYS = ["conversationId", "threadId", "threadRootId"] as const;

const agree = (places: readonly RunPlace[]) =>
  PLACE_KEYS.every(
    (key) => new Set(places.flatMap((place) => place[key] ?? [])).size <= 1
  );

/* Where an input reads or writes, from every id it names; none when its ids point at different places. The thread field narrows the place to that thread. */
export const placeOf = (
  input: Readonly<Record<string, unknown>>
): Option.Option<RunPlace> => {
  const places = [
    ...PLACE_FIELDS.flatMap((field) => {
      const value = input[field];
      return typeof value === "string"
        ? Option.toArray(Option.map(parseTarget(value), placeOfTarget))
        : [];
    }),
    ...threadPlace(input.thread),
  ];
  return agree(places)
    ? Option.some(Object.assign({}, ...places))
    : Option.none();
};

const TARGET_FIELDS = ["target", "from", "id"] as const;

export const targetIn = (input: Readonly<Record<string, unknown>>) =>
  Option.firstSomeOf(
    TARGET_FIELDS.map((field) => {
      const value = input[field];
      return typeof value === "string" ? parseTarget(value) : Option.none();
    })
  );

const PublicIdText = Schema.String.pipe(
  Schema.minLength(1),
  Schema.maxLength(512),
  Schema.filter((id) => Option.isSome(parseTarget(id)), {
    message: () => "not an Avazal id",
  })
);

const describedPublicId = (description: string) => ({
  description,
  jsonSchema: { type: "string", description },
});

export const publicId = ({ description }: { readonly description: string }) =>
  PublicIdText.annotations(describedPublicId(description));

export const PublicId = PublicIdText.annotations({
  identifier: "PublicId",
  ...describedPublicId(
    "An id from another result: chcv_… (channel or DM), chcv_…@<ts> (message), chcv_…/<file> (Slack List or canvas), chcv_…/<file>/<item> (list item), mthr_ (email thread), mmsg_, mdrf_, mcmp_, mout_, att_, macc_, doc_, drev_, cevt_, cnt_, trg_, arun_, aart_, aask_, blnk_, a Linear issue such as ENG-123, or linear:team:<id>, linear:view:<id>, linear:mine."
  ),
});
