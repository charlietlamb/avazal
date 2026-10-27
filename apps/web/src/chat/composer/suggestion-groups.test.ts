import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/testing/chat-boards";
import {
  broadcastSuggestions,
  channelSuggestions,
  memberSuggestions,
} from "@/chat/composer/autocomplete";
import {
  orderSuggestions,
  suggestionGroups,
} from "@/chat/composer/suggestion-groups";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat-fixture-board";

const board = chatBoard(new Date("2026-10-21T10:15:00Z"));
const conversations = board.conversations.map(fixtureConversation);
const members = fixtureMembers(board);
const design = conversations.find((entry) => entry.name === "design");

describe("suggestionGroups", () => {
  test("the @ menu lists people, then channels, then the broadcasts", () => {
    if (design === undefined) {
      throw new Error("no design");
    }
    const ordered = orderSuggestions([
      ...broadcastSuggestions("", design),
      ...channelSuggestions(conversations, "de", 2),
      ...memberSuggestions(members, "da"),
    ]);
    expect(
      suggestionGroups(ordered).map((group) => [
        group.label,
        group.entries.map((entry) => entry.index),
      ])
    ).toEqual([
      ["People", [0]],
      ["Channels", [1, 2]],
      [null, [3, 4, 5]],
    ]);
  });
});
