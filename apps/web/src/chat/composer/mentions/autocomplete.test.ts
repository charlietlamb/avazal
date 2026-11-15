import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  broadcastSuggestions,
  channelSuggestions,
  emojiSuggestions,
  findTrigger,
  groupSuggestions,
  lapsedMention,
  memberSuggestions,
  mentionPriority,
  runSuggestions,
  type Suggestion,
  suggestionToken,
  type TriggerMatch,
} from "@/chat/composer/mentions/autocomplete";
import { emojiSet } from "@/chat/emoji/emoji";
import { FIXTURE_RUNS } from "@/components/dev/agents/agent-fixtures";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const board = chatBoard(new Date("2026-10-21T10:15:00Z"));
const conversations = board.conversations.map(fixtureConversation);
const members = fixtureMembers(board);
const named = (name: string) => {
  const found = conversations.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`no ${name}`);
  }
  return found;
};

const labels = (suggestions: readonly Suggestion[]) =>
  suggestions.map((suggestion) => {
    switch (suggestion.kind) {
      case "member":
        return suggestion.member.name;
      case "broadcast":
        return `@${suggestion.range}`;
      case "channel":
        return `#${suggestion.conversation.name}`;
      case "group":
        return `@${suggestion.group.handle}`;
      case "object":
        return suggestion.summary.title;
      case "run":
        return suggestion.run.title;
      default:
        return `:${suggestion.name}:${suggestion.custom ? "custom" : ""}`;
    }
  });

describe("findTrigger", () => {
  test.each<[string, TriggerMatch]>([
    ["@", { trigger: "@", query: "", start: 0 }],
    ["hey @ma", { trigger: "@", query: "ma", start: 4 }],
    ["see #des", { trigger: "#", query: "des", start: 4 }],
    ["nice :ey", { trigger: ":", query: "ey", start: 5 }],
    ["(@priya.r", { trigger: "@", query: "priya.r", start: 1 }],
    ["@maya chen", { trigger: "@", query: "maya chen", start: 0 }],
    ["see @weekly sync ", { trigger: "@", query: "weekly sync ", start: 4 }],
  ])("%p opens", (text, expected) => {
    expect(findTrigger(text)).toEqual(expected);
  });

  test("the emoji button opens on a bare colon", () => {
    expect(findTrigger("nice :", 0)).toEqual({
      trigger: ":",
      query: "",
      start: 5,
    });
  });

  test.each([
    "mail@ex",
    "at 10:3",
    "nice :e",
    "#a b",
    "@one two three four five",
    "@maya  chen",
  ])("%p does not", (text) => {
    expect(findTrigger(text)).toBeNull();
  });
});

describe("lapsedMention", () => {
  test("closes a spaced mention once nothing matches", () => {
    expect(lapsedMention({ query: "maya hello" }, 0)).toBe(true);
    expect(lapsedMention({ query: "maya chen" }, 1)).toBe(false);
    expect(lapsedMention({ query: "nobody" }, 0)).toBe(false);
  });
});

describe("suggestions", () => {
  test("members rank prefix matches first and skip deleted people", () => {
    expect(labels(memberSuggestions(members, "da"))).toEqual(["Daniel Ortiz"]);
    expect(labels(memberSuggestions(members, "an")).at(0)).toBe("Ana Ruiz");
  });

  test("members rank channel people, channel bots, org people, bots, then external people", () => {
    const base = members[0] as Member;
    const member = (
      name: string,
      kind: Member["kind"],
      org: string
    ): Member => ({
      ...base,
      externalId: ExternalId.make(`U0${name.toUpperCase().replace(/\W/g, "")}`),
      orgExternalId: ExternalId.make(org),
      name,
      displayName: null,
      kind,
      deleted: false,
    });
    const directory = [
      member("Ada External", "person", "E0NORTHWIND"),
      member("Autumn", "bot", "E0AUTUMN"),
      member("Amir Org", "person", "E0AUTUMN"),
      member("atmn", "bot", "E0AUTUMN"),
      member("Tanvir Ahmed", "person", "E0AUTUMN"),
      member("Capy", "bot", "E0AUTUMN"),
      member("Ayush", "person", "E0AUTUMN"),
    ];
    const inChannel = new Set(
      directory
        .filter((entry) =>
          ["Ayush", "Tanvir Ahmed", "atmn"].includes(entry.name)
        )
        .map((entry) => entry.externalId)
    );
    const priority = mentionPriority(inChannel, board.orgs);
    expect(labels(memberSuggestions(directory, "a", priority))).toEqual([
      "Ayush",
      "Tanvir Ahmed",
      "atmn",
      "Amir Org",
      "Autumn",
      "Ada External",
      "Capy",
    ]);
    expect(labels(memberSuggestions(directory, "", priority))).toEqual([
      "Tanvir Ahmed",
      "Ayush",
      "atmn",
      "Amir Org",
      "Autumn",
      "Capy",
      "Ada External",
    ]);
    expect(labels(memberSuggestions(directory, "autumn", priority)).at(0)).toBe(
      "Autumn"
    );
  });

  test("an exact name beats a closer tier", () => {
    const base = members[0] as Member;
    const sam = {
      ...base,
      externalId: ExternalId.make("U0SAM"),
      name: "Sam",
      displayName: null,
      deleted: false,
    };
    const samantha = {
      ...base,
      externalId: ExternalId.make("U0SAMANTHA"),
      name: "Samantha",
      displayName: null,
      deleted: false,
    };
    const priority = mentionPriority(
      new Set([samantha.externalId]),
      board.orgs
    );
    expect(labels(memberSuggestions([samantha, sam], "sam", priority))).toEqual(
      ["Sam", "Samantha"]
    );
    expect(labels(memberSuggestions([samantha, sam], "sa", priority))).toEqual([
      "Samantha",
      "Sam",
    ]);
  });

  test("broadcasts only show in channels", () => {
    expect(labels(broadcastSuggestions("here", named("design")))).toEqual([
      "@here",
    ]);
    const dm = conversations.find((entry) => entry.kind === "dm");
    expect(dm && broadcastSuggestions("here", dm)).toEqual([]);
  });

  test("broadcasts wait for the whole keyword", () => {
    expect(broadcastSuggestions("", named("design"))).toEqual([]);
    expect(broadcastSuggestions("ev", named("design"))).toEqual([]);
    expect(broadcastSuggestions("everyon", named("design"))).toEqual([]);
    expect(labels(broadcastSuggestions("Channel", named("design")))).toEqual([
      "@channel",
    ]);
  });

  test("channels skip direct messages", () => {
    expect(labels(channelSuggestions(conversations, "des"))).toEqual([
      "#design",
    ]);
  });

  test("emoji mix the standard table and custom emoji", () => {
    const custom = emojiSet([
      { name: "eyes-on-it", url: "https://e.example/e.png", aliasFor: null },
    ]);
    expect(labels(emojiSuggestions("eye", custom))).toEqual(
      expect.arrayContaining([":eyes:", ":eyes-on-it:custom"])
    );
  });

  test("custom emoji override standard names without duplicate choices", () => {
    const custom = emojiSet([
      { name: "smile", url: "https://e.example/smile.gif", aliasFor: null },
      { name: "smile_alias", url: null, aliasFor: "smile" },
    ]);
    const matches = emojiSuggestions("smile", custom);
    expect(
      matches.filter(
        (entry) => entry.kind === "emoji" && entry.name === "smile"
      )
    ).toEqual([{ kind: "emoji", name: "smile", custom: true }]);
    expect(labels(matches)).toContain(":smile_alias:custom");
  });

  test("emoji suggestions scroll through up to 25 matches", () => {
    const custom = emojiSet(
      Array.from({ length: 30 }, (_, i) => ({
        name: `parrot_${i}`,
        url: "https://e.example/p.gif",
        aliasFor: null,
      }))
    );
    expect(emojiSuggestions("parrot", custom)).toHaveLength(25);
  });

  test("user groups match by handle, prefix first", () => {
    expect(labels(groupSuggestions(board.usergroups, "e"))).toEqual([
      "@eng",
      "@design-team",
    ]);
    expect(labels(groupSuggestions(board.usergroups, "zq"))).toEqual([]);
    const [first] = groupSuggestions(board.usergroups, "design");
    expect(first === undefined ? null : suggestionToken(first)).toEqual({
      _tag: "GroupMention",
      groupId: ExternalId.make("S0DESIGN"),
    });
  });

  test("a choice becomes the token the editor inserts", () => {
    expect(
      suggestionToken({ kind: "channel", conversation: named("design") })
    ).toEqual({
      _tag: "ConversationMention",
      conversationExternalId: named("design").externalId,
    });
    expect(suggestionToken({ kind: "broadcast", range: "here" })).toEqual({
      _tag: "Broadcast",
      range: "here",
    });
  });
});

describe("runSuggestions", () => {
  const runs = FIXTURE_RUNS.map(({ view }) => view);
  const titles = (query: string) => labels(runSuggestions(runs, query));

  test("a bare @ offers the three most recent runs", () => {
    expect(titles("")).toEqual(runs.slice(0, 3).map(({ title }) => title));
  });

  test("typing narrows runs by title and inserts a link to the run", () => {
    expect(titles("billing")).toEqual(["Rename billing webhook"]);
    const [first] = runSuggestions(runs, "billing");
    expect(first && suggestionToken(first)).toEqual({
      _tag: "Link",
      url: "https://www.avazal.com/agents?run=arun_billing",
      text: "Rename billing webhook",
    });
  });
});
