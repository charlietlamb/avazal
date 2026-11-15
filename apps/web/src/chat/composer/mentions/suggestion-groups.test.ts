import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { Suggestion } from "@/chat/composer/mentions/autocomplete";
import { suggestionGroups } from "@/chat/composer/mentions/suggestion-groups";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const board = chatBoard(new Date("2026-10-21T10:15:00Z"));
const [conversation] = board.conversations.map(fixtureConversation);
const [member] = fixtureMembers(board);
const [group] = board.usergroups;

describe("suggestionGroups", () => {
  test("labels each run of one kind, in the order given", () => {
    if (!(conversation && member && group)) {
      throw new Error("empty board");
    }
    const suggestions: readonly Suggestion[] = [
      { kind: "broadcast", range: "here" },
      { kind: "channel", conversation },
      { kind: "member", member, outside: false },
      { kind: "member", member, outside: true },
      { kind: "group", group: { ...group, disabled: false } },
    ];
    expect(
      suggestionGroups(suggestions).map((entry) => [
        entry.label,
        entry.entries.map(({ index }) => index),
      ])
    ).toEqual([
      [null, [0]],
      ["Channels", [1]],
      ["People", [2, 3]],
      ["Groups", [4]],
    ]);
  });
});
