import { chatBoard } from "@avazal/chat-fixtures/chat-boards";
import type { Conversation, Member } from "@avazal/schema/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { DirectoryBackend } from "@/chat/directory-backend";
import {
  conversationIdOf,
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat-fixture-board";
import { CHAT_FIXTURE_NOW } from "@/components/dev/chat-fixtures";
import { peopleFixture } from "@/components/dev/chat-people-fixture";
import { searchFixture } from "@/components/dev/chat-search-fixture";

const board = chatBoard(CHAT_FIXTURE_NOW);
const members = fixtureMembers(board);
const conversations = board.conversations.map(fixtureConversation);
const people = peopleFixture(board);

const entryOf = (conversationId: ConversationId) =>
  board.conversations.find(
    (entry) => conversationIdOf(entry.fields.externalId) === conversationId
  );

const memberById = (memberId: ExternalId) =>
  members.find((member) => member.externalId === memberId);

const membersOf = (conversationId: ConversationId) => ({
  members: (entryOf(conversationId)?.memberIds ?? []).flatMap((memberId) => {
    const member = memberById(memberId);
    return member === undefined ? [] : [member];
  }),
});

const matches = (needle: string, ...haystack: (string | null)[]) =>
  haystack.some((value) => value?.toLowerCase().includes(needle) ?? false);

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

const directoryOnly = (
  name: string,
  purpose: string,
  memberCount: number,
  archived: boolean
) => ({
  conversation: { ...created(name), purpose, archived },
  memberCount,
  joined: false,
});

const UNJOINED_CHANNELS = [
  directoryOnly("design-reviews", "Weekly crit, async feedback", 12, false),
  directoryOnly(
    "launch-planning",
    "Dates, owners and the launch list",
    9,
    false
  ),
  directoryOnly("launch-2025", "Last year's launch", 14, true),
];

export const FIXTURE_DIRECTORY_BACKEND: DirectoryBackend = {
  setMyPhoto: () =>
    Promise.reject(new Error("This preview does not change profile photos")),
  writeUsergroup: () =>
    Promise.reject(new Error("This preview does not save user groups")),
  actOnConversation: noop,
  resolveMembers: noop,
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
          joined: entry.memberIds.includes(board.me),
        }))
        .concat(
          UNJOINED_CHANNELS.filter((channel) =>
            matches(query.toLowerCase(), channel.conversation.name)
          )
        ),
    }),
  fetchConversationMembers: (conversationId) =>
    Promise.resolve(membersOf(conversationId)),
  fetchDirectoryMembers: (_workspaceId, query) =>
    Promise.resolve(
      people.members.filter((member: Member) =>
        matches(query.toLowerCase(), member.name, member.displayName)
      )
    ),
  fetchUsergroups: () =>
    Promise.resolve({ usergroups: board.usergroups, members }),
  inviteMembers: (conversationId) => Promise.resolve(membersOf(conversationId)),
  openDirectMessage: (_workspaceId, memberIds) =>
    Promise.resolve(people.directOf(memberIds) ?? firstConversation()),
  removeMember: (conversationId) => Promise.resolve(membersOf(conversationId)),
  searchChat: (input) => Promise.resolve(searchFixture(input)),
  ...people.people,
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
