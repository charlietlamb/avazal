import { chatScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import {
  chatConversation,
  chatFile,
  chatMember,
  chatMessage,
  chatOrg,
  chatSidebarImport,
  chatSidebarSection,
  chatUsergroup,
  chatWorkspace,
} from "@avazal/db/schema";
import {
  ConversationProperties,
  MemberStatus,
  ProfileField,
} from "@avazal/schema/chat";
import {
  AppAuthor,
  Attachment,
  SystemEvent,
} from "@avazal/schema/chat-message";
import { plainText, RichText } from "@avazal/schema/chat-rich-text";
import { SlackSidebarSnapshot } from "@avazal/schema/chat-sidebar-sections";
import { Schema } from "effect";
import { linkTags } from "../domain/link-tags";

const OptionalText = Schema.NullOr(Schema.String);

export const ChatMessages = sealedTable(chatMessage, {
  scope: ["workspaceId", chatScope],
  rowId: ["conversationId", "externalId"],
  cells: {
    content: RichText,
    attachments: Schema.Array(Attachment),
    appProfile: Schema.NullOr(AppAuthor),
    system: Schema.NullOr(SystemEvent),
  },
  search: {
    from: ["content"],
    text: (cells) => [plainText(cells.content)],
    tags: (cells) => linkTags(cells.content),
  },
});

export const ChatConversations = sealedTable(chatConversation, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    name: OptionalText,
    topic: OptionalText,
    purpose: OptionalText,
    properties: ConversationProperties,
  },
});

export const ChatMembers = sealedTable(chatMember, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    name: Schema.String,
    displayName: OptionalText,
    title: OptionalText,
    email: OptionalText,
    avatarUrl: OptionalText,
    pronouns: OptionalText,
    fields: Schema.Array(ProfileField),
    status: Schema.NullOr(MemberStatus),
  },
  lookups: { emailLookup: { from: "email", value: (cells) => cells.email } },
});

export const ChatUsergroups = sealedTable(chatUsergroup, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    handle: Schema.String,
    name: Schema.String,
    description: OptionalText,
  },
});

export const ChatFiles = sealedTable(chatFile, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: {
    name: Schema.String,
    title: OptionalText,
    urlPrivate: OptionalText,
    thumbUrl: OptionalText,
  },
  search: {
    from: ["name", "title"],
    text: (cells) => [cells.name, cells.title ?? ""],
  },
});

const placeCells = {
  name: Schema.String,
  domain: OptionalText,
  iconUrl: OptionalText,
};

export const ChatOrgs = sealedTable(chatOrg, {
  scope: ["workspaceId", chatScope],
  rowId: ["workspaceId", "externalId"],
  cells: placeCells,
});

export const ChatWorkspaces = sealedTable(chatWorkspace, {
  scope: ["id", chatScope],
  rowId: ["id"],
  cells: placeCells,
});

export const ChatSidebarSections = sealedTable(chatSidebarSection, {
  scope: ["workspaceId", chatScope],
  rowId: ["id"],
  cells: { name: OptionalText, emoji: OptionalText },
});

export const ChatSidebarImports = sealedTable(chatSidebarImport, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId"],
  cells: { snapshot: SlackSidebarSnapshot },
});
