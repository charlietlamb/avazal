import type { Conversation, Member } from "@avazal/schema/chat";
import type { MemberProfile } from "@avazal/schema/chat-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { MessageHit, SearchPage } from "@avazal/schema/chat-search-api";
import { chatBoard } from "@avazal/testing/chat-boards";
import type { DirectoryBackend } from "@/chat/directory-backend";
import {
  conversationIdOf,
  fixtureConversation,
  fixtureMembers,
  fixtureMessage,
  isTopLevel,
} from "@/components/dev/chat-fixture-board";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat-fixtures";

const board = chatBoard(CHAT_FIXTURE_NOW);
const members = fixtureMembers(board);
const conversations = board.conversations.map(fixtureConversation);

const entryOf = (conversationId: ConversationId) =>
  board.conversations.find(
    (entry) => conversationIdOf(entry.fields.externalId) === conversationId
  );

const memberById = (memberId: ExternalId) =>
  members.find((member) => member.externalId === memberId);

const profileOf = (memberId: ExternalId): MemberProfile => {
  const member = memberById(memberId) ?? members[0];
  if (member === undefined) {
    throw new Error("The board has no members");
  }
  const presence = board.presence.find((entry) => entry.memberId === memberId);
  return {
    member,
    presence:
      presence === undefined
        ? null
        : {
            memberId,
            state: presence.state,
            source: "provider",
            inCall: false,
            dndUntil: null,
            checkedAt: CHAT_FIXTURE_NOW,
          },
  };
};

const membersOf = (conversationId: ConversationId) => ({
  members: (entryOf(conversationId)?.memberIds ?? []).flatMap((memberId) => {
    const member = memberById(memberId);
    return member === undefined ? [] : [member];
  }),
});

const matches = (needle: string, ...haystack: (string | null)[]) =>
  haystack.some((value) => value?.toLowerCase().includes(needle) ?? false);

const plainText = (hit: MessageHit) =>
  JSON.stringify(hit.message.content).toLowerCase();

const searchBoard = (query: string): SearchPage => {
  const needle = query.trim().toLowerCase();
  const messages = board.conversations.flatMap((entry) =>
    entry.messages
      .filter(isTopLevel)
      .map(
        (message): MessageHit => ({
          message: fixtureMessage(entry, message),
          source: "local",
        })
      )
      .filter((hit) => plainText(hit).includes(needle))
  );
  const people = members.filter((member) =>
    matches(needle, member.name, member.displayName, member.title)
  );
  const channels = conversations.filter((conversation) =>
    matches(needle, conversation.name, conversation.purpose)
  );
  const direct = messages.filter((hit) =>
    conversations.some(
      (conversation) =>
        conversation.id === hit.message.conversationId &&
        (conversation.kind === "dm" || conversation.kind === "group")
    )
  );
  return {
    counts: {
      messages: messages.length,
      dms: direct.length,
      files: 0,
      people: people.length,
      channels: channels.length,
      canvases: 0,
    },
    messages,
    files: [],
    people,
    channels,
    conversations,
    members,
    provider: "unused",
  };
};

const noop = () => Promise.resolve();

const firstConversation = (): Conversation => {
  const [first] = conversations;
  if (first === undefined) {
    throw new Error("The board has no conversations");
  }
  return first;
};

const created = (name: string): Conversation => ({
  ...firstConversation(),
  id: conversationIdOf(`C0${name.toUpperCase()}`),
  name,
  topic: null,
  purpose: null,
});

export const FIXTURE_DIRECTORY_BACKEND: DirectoryBackend = {
  actOnConversation: noop,
  createChannel: (_workspaceId, body) => Promise.resolve(created(body.name)),
  fetchChannelDirectory: (_workspaceId, query) =>
    Promise.resolve({
      channels: board.conversations
        .filter(
          (entry) =>
            (entry.fields.kind === "channel" ||
              entry.fields.kind === "private") &&
            matches(query.toLowerCase(), entry.fields.name)
        )
        .map((entry) => ({
          conversation: fixtureConversation(entry),
          memberCount: entry.memberIds.length,
          joined: true,
        })),
    }),
  fetchConversationMembers: (conversationId) =>
    Promise.resolve(membersOf(conversationId)),
  fetchDirectoryMembers: (_workspaceId, query) =>
    Promise.resolve(
      members.filter((member: Member) =>
        matches(query.toLowerCase(), member.name, member.displayName)
      )
    ),
  fetchProfile: (_workspaceId, memberId) =>
    Promise.resolve(profileOf(memberId)),
  fetchUsergroups: () =>
    Promise.resolve({ usergroups: board.usergroups, members }),
  inviteMembers: (conversationId) => Promise.resolve(membersOf(conversationId)),
  openDirectMessage: () => Promise.resolve(firstConversation()),
  removeMember: (conversationId) => Promise.resolve(membersOf(conversationId)),
  searchChat: (input) => Promise.resolve(searchBoard(input.q)),
  setMyDnd: () => Promise.resolve(profileOf(board.me)),
  setMyPresence: () => Promise.resolve(profileOf(board.me)),
  setMyProfile: () => Promise.resolve(profileOf(board.me)),
  setMyStatus: () => Promise.resolve(profileOf(board.me)),
  updateConversation: (conversationId) => {
    const entry = entryOf(conversationId);
    const conversation =
      entry === undefined ? firstConversation() : fixtureConversation(entry);
    return Promise.resolve({
      conversation,
      memberCount: entry?.memberIds.length ?? 0,
      createdBy: memberById(board.me) ?? null,
      createdAt: CHAT_FIXTURE_NOW,
    });
  },
};
