import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  absentAgents,
  absentNotice,
  listNames,
} from "@/chat/composer/mentions/absent-mentions";
import { mentionCandidates } from "@/chat/composer/mentions/mention-candidates";
import { rankMentions } from "@/chat/composer/mentions/mention-rank";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const board = chatBoard(new Date("2026-10-21T10:15:00Z"));
const people = fixtureMembers(board);
const person = people[0] as Member;
const channel = fixtureConversation(
  board.conversations.find((entry) => entry.fields.kind === "channel") ??
    (board.conversations[0] as (typeof board.conversations)[number])
);

const agent = (externalId: string, name: string, kind: Member["kind"]) =>
  ({
    ...person,
    externalId: ExternalId.make(externalId),
    name,
    displayName: null,
    kind,
  }) satisfies Member;

const devin = agent("U0DEVIN", "Devin", "bot");
const linear = agent("U0LINEAR", "Linear", "app");
const directory = new Map(
  [...people, devin, linear].map((member) => [member.externalId, member])
);

const mentioning = (...ids: readonly string[]): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [
        ...ids.map((id) => ({
          _tag: "MemberMention" as const,
          memberId: ExternalId.make(id),
        })),
        { _tag: "Text", text: " can you take a look?" },
      ],
    },
  ],
});

const names = (members: readonly Member[]) =>
  members.map((member) => member.name);

describe("absentAgents", () => {
  test("bots and apps mentioned outside the channel are flagged once each", () => {
    expect(
      names(
        absentAgents(
          mentioning(devin.externalId, linear.externalId, devin.externalId),
          channel,
          [person],
          directory
        )
      )
    ).toEqual(["Devin", "Linear"]);
  });

  test("a bot already in the channel is not flagged", () => {
    expect(
      absentAgents(
        mentioning(devin.externalId),
        channel,
        [person, devin],
        directory
      )
    ).toEqual([]);
  });

  test("people, unknown ids and plain text are left alone", () => {
    expect(
      absentAgents(
        mentioning(person.externalId, "U0NOBODY"),
        channel,
        [devin],
        directory
      )
    ).toEqual([]);
  });

  test("nothing is flagged before the member list has loaded", () => {
    expect(
      absentAgents(mentioning(devin.externalId), channel, [], directory)
    ).toEqual([]);
  });

  test("only channels can add members, so direct messages are never flagged", () => {
    const dm: Conversation = { ...channel, kind: "dm" };
    expect(
      absentAgents(mentioning(devin.externalId), dm, [person], directory)
    ).toEqual([]);
  });
});

describe("absentNotice", () => {
  test("names the missing agents and the channel like Slack does", () => {
    expect(absentNotice([devin], "parity")).toEqual({
      title: "Devin isn't in #parity",
      detail: "It won't see your mention until you add it.",
      added: "Added Devin to #parity",
      again: "Mention it again to get a reply.",
    });
    expect(absentNotice([devin, linear], "parity").title).toBe(
      "Devin and Linear aren't in #parity"
    );
  });
});

describe("the @ menu", () => {
  test("offers bots and apps alongside people", () => {
    const offered = (query: string) =>
      rankMentions(
        mentionCandidates(
          {
            broadcasts: [],
            channels: [],
            groups: [],
            members: [...people, devin, linear],
            objects: [],
            runs: [],
          },
          {
            affinity: new Map(),
            band: () => 0,
            now: 0,
            outside: () => false,
            speakers: new Map(),
          }
        ),
        query
      ).flatMap((suggestion) =>
        suggestion.kind === "member" ? [suggestion.member.name] : []
      );
    expect(offered("dev")).toContain("Devin");
    expect(offered("linear")).toContain("Linear");
  });
});

describe("listNames", () => {
  test("joins with commas and a final and", () => {
    expect(listNames(["A", "B", "C"])).toBe("A, B and C");
    expect(listNames(["A"])).toBe("A");
    expect(listNames([])).toBe("");
  });
});
