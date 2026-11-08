import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import {
  broadcastSuggestions,
  channelSuggestions,
  groupSuggestions,
  memberSuggestions,
} from "@/chat/composer/mentions/autocomplete";
import {
  orderSuggestions,
  suggestionGroups,
} from "@/chat/composer/mentions/suggestion-groups";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const board = chatBoard(new Date("2026-10-21T10:15:00Z"));
const conversations = board.conversations.map(fixtureConversation);
const members = fixtureMembers(board);
const design = conversations.find((entry) => entry.name === "design");

describe("suggestionGroups", () => {
  test("the @ menu lists people, groups, channels, then the broadcasts", () => {
    if (design === undefined) {
      throw new Error("no design");
    }
    const ordered = orderSuggestions([
      ...broadcastSuggestions("here", design),
      ...channelSuggestions(conversations, "de", 2),
      ...memberSuggestions(members, "da"),
      ...groupSuggestions(board.usergroups, "design"),
    ]);
    expect(
      suggestionGroups(ordered).map((group) => [
        group.label,
        group.entries.map((entry) => entry.index),
      ])
    ).toEqual([
      ["People", [0]],
      ["Groups", [1]],
      ["Channels", [2, 3]],
      [null, [4]],
    ]);
  });
});
