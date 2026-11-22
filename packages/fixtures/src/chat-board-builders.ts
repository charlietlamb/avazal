import type {
  ChatEmoji,
  ChatOrg,
  ConversationFields,
  MemberFields,
  PresenceState,
  Usergroup,
} from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  AppAuthor,
  Attachment,
  ChatFile,
  MessageAuthor,
  MessageFields,
} from "@avazal/schema/chat/messages/message";
import type {
  Inline,
  RichText,
  RichTextText,
  TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import { COMPANY } from "./story";

export interface BoardReaction {
  readonly emoji: string;
  readonly memberIds: readonly ExternalId[];
}

export interface BoardMessage extends MessageFields {
  readonly files: readonly ChatFile[];
  readonly pinned: boolean;
  readonly reactions: readonly BoardReaction[];
}

export interface BoardConversation {
  readonly fields: ConversationFields;
  readonly following: readonly ExternalId[];
  readonly lastReadId: ExternalId | null;
  readonly memberIds: readonly ExternalId[];
  readonly messages: readonly BoardMessage[];
  readonly muted: boolean;
}

export interface ChatBoard {
  readonly conversations: readonly BoardConversation[];
  readonly emoji: readonly ChatEmoji[];
  readonly me: ExternalId;
  readonly members: readonly MemberFields[];
  readonly orgs: readonly ChatOrg[];
  readonly presence: readonly {
    readonly memberId: ExternalId;
    readonly state: PresenceState;
  }[];
  readonly usergroups: readonly Usergroup[];
  readonly workspace: {
    readonly externalId: ExternalId;
    readonly name: string;
    readonly domain: string;
    readonly iconUrl: string | null;
    readonly ownAppId: ExternalId;
    readonly plan: "free" | "paid";
  };
}

export const id = (value: string) => ExternalId.make(value);

const MINUTE = 60_000;

export const clockOf = (now: Date) => ({
  minutesAgo: (minutes: number) => new Date(now.getTime() - minutes * MINUTE),
  daysAgo: (days: number, minutes = 0) =>
    new Date(now.getTime() - days * 1440 * MINUTE - minutes * MINUTE),
});

export const tsOf = (at: Date) => id((at.getTime() / 1000).toFixed(6));

export const chatFile = (
  fileId: string,
  name: string,
  extra: Partial<ChatFile> = {}
): ChatFile => ({
  id: id(fileId),
  name,
  title: name,
  mimeType: null,
  fileType: name.split(".").pop() ?? null,
  mode: "hosted",
  size: null,
  imageSize: null,
  access: "ok",
  deletedAt: null,
  ...extra,
});

export const t = (text: string, style?: TextStyle): RichTextText =>
  style === undefined ? { _tag: "Text", text } : { _tag: "Text", text, style };

export const mention = (memberId: string): Inline => ({
  _tag: "MemberMention",
  memberId: id(memberId),
});

export const link = (url: string, text: string): Inline => ({
  _tag: "Link",
  url,
  text,
});

export const paragraph = (...inlines: readonly Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});

export const plain = (text: string) => paragraph(t(text));

export const person = (
  externalId: string,
  name: string,
  title: string,
  extra: Partial<MemberFields> = {}
): MemberFields => ({
  externalId: id(externalId),
  orgExternalId: id("E0AUTUMN"),
  kind: "person",
  name,
  displayName: name.split(" ")[0] ?? name,
  title,
  email: `${name.split(" ")[0]?.toLowerCase()}@${COMPANY.domain}`,
  avatarUrl: null,
  avatarImages: [],
  timeZone: "Europe/London",
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
  ...extra,
});

export const appMember = (externalId: string, name: string): MemberFields => ({
  ...person(externalId, name, ""),
  kind: "app",
  displayName: name,
  title: null,
  email: null,
  timeZone: null,
});

export const app = (
  appId: string,
  name: string,
  extra: Partial<AppAuthor> = {}
): MessageAuthor => ({
  _tag: "App",
  appId: id(appId),
  name,
  iconUrl: null,
  iconEmoji: null,
  memberId: null,
  ...extra,
});

export const by = (memberId: string): MessageAuthor => ({
  _tag: "Member",
  memberId: id(memberId),
});

export interface SayOptions {
  readonly attachments?: readonly Attachment[];
  readonly editedAt?: Date;
  readonly files?: readonly ChatFile[];
  readonly kind?: MessageFields["kind"];
  readonly pinned?: boolean;
  readonly reactions?: readonly BoardReaction[];
  readonly rootAt?: Date;
}

export const say = (
  at: Date,
  author: MessageAuthor,
  content: RichText,
  options: SayOptions = {}
): BoardMessage => ({
  id: tsOf(at),
  sentAt: at,
  author,
  kind: options.kind ?? (author._tag === "App" ? "app" : "message"),
  system: null,
  content,
  attachments: options.attachments ?? [],
  thread:
    options.rootAt === undefined
      ? null
      : {
          rootId: tsOf(options.rootAt),
          replyCount: 0,
          replyMemberIds: [],
          latestReplyAt: null,
          broadcast: false,
          locked: false,
        },
  editedAt: options.editedAt ?? null,
  restricted: null,
  files: options.files ?? [],
  pinned: options.pinned ?? false,
  reactions: options.reactions ?? [],
});

export const withReplies = (
  root: BoardMessage,
  replies: readonly BoardMessage[]
): readonly BoardMessage[] => {
  const latest = replies.at(-1);
  return [
    {
      ...root,
      thread: {
        rootId: root.id,
        replyCount: replies.length,
        replyMemberIds: [
          ...new Set(
            replies.flatMap((reply) => {
              const memberId =
                reply.author._tag === "Unknown" ? null : reply.author.memberId;
              return memberId === null ? [] : [memberId];
            })
          ),
        ],
        latestReplyAt: latest?.sentAt ?? null,
        broadcast: false,
        locked: false,
      },
    },
    ...replies,
  ];
};

export const conversation = (
  fields: Pick<ConversationFields, "externalId" | "kind"> &
    Partial<ConversationFields>,
  rest: Omit<BoardConversation, "fields" | "muted" | "following"> &
    Partial<Pick<BoardConversation, "muted" | "following">>
): BoardConversation => ({
  fields: {
    name: null,
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    ...fields,
  },
  muted: rest.muted ?? false,
  following: rest.following ?? [],
  memberIds: rest.memberIds,
  lastReadId: rest.lastReadId,
  messages: [...rest.messages].sort(
    (left, right) => left.sentAt.getTime() - right.sentAt.getTime()
  ),
});

export const readThrough = (messages: readonly BoardMessage[], at?: Date) => {
  const read = messages
    .filter(
      (message) => at === undefined || message.sentAt.getTime() <= at.getTime()
    )
    .sort((left, right) => left.sentAt.getTime() - right.sentAt.getTime());
  return read.at(-1)?.id ?? null;
};
