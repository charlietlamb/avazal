import type { SearchInput } from "@/chat/api/directory-api";
import { localSearch } from "@/chat/search/local-search";
import { fixtureMessage } from "@/components/dev/chat/fixtures/chat-fixture-board";
import {
  FIXTURE_BOARD as board,
  FIXTURE_CONVERSATIONS as conversations,
  FIXTURE_MEMBERS as members,
} from "@/components/dev/chat/fixtures/chat-fixture-store";

const messages = board.conversations.flatMap((entry) =>
  entry.messages.map((message) => fixtureMessage(entry, message))
);

export const searchFixture = (input: SearchInput) =>
  localSearch(input, { conversations, members, messages });
