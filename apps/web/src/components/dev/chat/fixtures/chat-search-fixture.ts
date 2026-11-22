import {
  type FileHit,
  type MessageHit,
  SEARCH_PAGE,
  type SearchHas,
  type SearchPage,
} from "@avazal/schema/chat/api/search";
import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import type { SearchInput } from "@/chat/api/directory-api";
import { queryTerms, searchInlines } from "@/chat/search/search-highlight";
import { fixtureMessage } from "@/components/dev/chat/fixtures/chat-fixture-board";
import {
  FIXTURE_BOARD as board,
  FIXTURE_CONVERSATIONS as conversations,
  FIXTURE_MEMBERS as members,
} from "@/components/dev/chat/fixtures/chat-fixture-store";

const allMessages: readonly ChatMessage[] = board.conversations.flatMap(
  (entry) => entry.messages.map((message) => fixtureMessage(entry, message))
);

const inlineText = (inline: Inline) => {
  switch (inline._tag) {
    case "Text":
      return inline.text;
    case "Link":
      return inline.text ?? inline.url;
    default:
      return "";
  }
};

const textOf = (message: ChatMessage) =>
  [
    searchInlines(message.content).map(inlineText).join(""),
    JSON.stringify(message.attachments),
  ]
    .join(" ")
    .toLowerCase();

const occurrences = (haystack: string, terms: readonly string[]) =>
  terms.reduce((total, term) => total + haystack.split(term).length - 1, 0);

const matchesAll = (haystack: string, terms: readonly string[]) =>
  terms.every((term) => haystack.includes(term));

const fieldsMatch = (terms: readonly string[], ...fields: (string | null)[]) =>
  matchesAll(fields.join(" ").toLowerCase(), terms);

const isDm = (conversation: Conversation | undefined) =>
  conversation?.kind === "dm" || conversation?.kind === "group";

const conversationOf = (message: ChatMessage) =>
  conversations.find(
    (conversation) => conversation.id === message.conversationId
  );

const authorId = (message: ChatMessage) => {
  switch (message.author._tag) {
    case "Member":
      return message.author.memberId;
    case "App":
      return message.author.memberId;
    default:
      return null;
  }
};

const HAS: Readonly<Record<SearchHas, (message: ChatMessage) => boolean>> = {
  link: (message) =>
    searchInlines(message.content).some((inline) => inline._tag === "Link") ||
    message.attachments.some((attachment) => attachment._tag === "Unfurl"),
  file: (message) => message.files.length > 0,
  reaction: (message) => message.reactions.length > 0,
  pin: (message) => message.pinned,
};

const inScope = (input: SearchInput) => (message: ChatMessage) =>
  message.deletedAt === null &&
  message.kind !== "system" &&
  (input.in === undefined || message.conversationId === input.in) &&
  (input.from === undefined || authorId(message) === input.from) &&
  (input.after === undefined || message.sentAt >= input.after) &&
  (input.before === undefined || message.sentAt < input.before);

const newestFirst = (left: MessageHit, right: MessageHit) =>
  right.message.sentAt.getTime() - left.message.sentAt.getTime();

export const searchFixture = (input: SearchInput): SearchPage => {
  const terms = queryTerms(input.q);
  const scoped = allMessages.filter(inScope(input));
  const ranked = scoped
    .filter((message) => matchesAll(textOf(message), terms))
    .filter((message) => input.has === undefined || HAS[input.has](message))
    .filter((message) => !input.threads || message.thread !== null)
    .map((message): MessageHit => ({ message, source: "local" }))
    .toSorted(
      input.sort === "newest"
        ? newestFirst
        : (left, right) =>
            occurrences(textOf(right.message), terms) -
              occurrences(textOf(left.message), terms) ||
            newestFirst(left, right)
    );
  const direct = ranked.filter((hit) => isDm(conversationOf(hit.message)));
  const files = scoped.flatMap((message) =>
    message.files
      .filter((file) => fieldsMatch(terms, file.name, file.title))
      .map(
        (file): FileHit => ({
          file,
          conversationId: message.conversationId,
          sharedBy: authorId(message),
          sharedAt: message.sentAt,
        })
      )
  );
  const people = members.filter(
    (member) =>
      member.kind === "person" &&
      fieldsMatch(terms, member.name, member.displayName, member.title)
  );
  const channels = conversations.filter(
    (conversation) =>
      !isDm(conversation) &&
      conversation.kind !== "self" &&
      fieldsMatch(terms, conversation.name, conversation.purpose)
  );
  const canvases = files.filter((hit) => hit.file.mode === "canvas");
  const hits = input.type === "dms" ? direct : ranked;
  const limit = input.limit ?? SEARCH_PAGE;
  return {
    counts: {
      messages: ranked.length,
      dms: direct.length,
      files: files.length,
      people: people.length,
      channels: channels.length,
      canvases: canvases.length,
    },
    messages: hits.slice(0, limit),
    more: hits.length > limit,
    files: input.type === "canvases" ? canvases : files,
    people,
    channels,
    conversations,
    members,
    provider: "unused",
  };
};
