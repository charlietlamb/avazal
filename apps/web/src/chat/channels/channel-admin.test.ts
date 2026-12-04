import { describe, expect, test } from "bun:test";
import { person } from "@avazal/fixtures/chat-board-builders";
import type { ChatOrg, Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  channelNameDraft,
  conversationUrl,
  createdLine,
  externalOrg,
  isChannelName,
  memberGroups,
  orgsById,
  postingLines,
  rowExternalOrgs,
} from "@/chat/channels/channel-admin";

const workspaceId = ChatWorkspaceId.make("chws_autumn");

const member = (id: string, name: string, org: string): Member => ({
  workspaceId,
  ...person(id, name, "Title", { orgExternalId: ExternalId.make(org) }),
});

const org = (id: string, name: string, isHome: boolean): ChatOrg => ({
  externalId: ExternalId.make(id),
  name,
  domain: null,
  iconUrl: null,
  isHome,
});

const orgs = orgsById([
  org("E0AUTUMN", "Autumn", true),
  org("E0NORTHWIND", "Northwind", false),
]);

const charlie = member("U0CHARLIE", "Charlie Lamb", "E0AUTUMN");
const maya = member("U0MAYA", "Maya Chen", "E0AUTUMN");
const ana = member("U0ANA", "Ana Ruiz", "E0NORTHWIND");

describe("channel names", () => {
  test("typing lowercases, turns spaces into hyphens and drops other characters", () => {
    expect(channelNameDraft("Q4 Launch")).toBe("q4-launch");
    expect(channelNameDraft("#Design.Reviews!")).toBe("designreviews");
    expect(channelNameDraft("  ops  team ")).toBe("ops-team-");
    expect(channelNameDraft("_private")).toBe("private");
  });

  test("a draft never runs past 80 characters", () => {
    expect(channelNameDraft("a".repeat(100))).toHaveLength(80);
  });

  test("every normalised draft that is not empty is a valid channel name", () => {
    for (const input of ["Q4 Launch", "#design", "Eng_on-call 2", "ä-b"]) {
      expect(isChannelName(channelNameDraft(input))).toBe(true);
    }
    expect(isChannelName("")).toBe(false);
    expect(isChannelName("Design")).toBe(false);
  });
});

test("a conversation link opens the same conversation in the same workspace", () => {
  expect(
    conversationUrl(
      { origin: "http://localhost:3015", pathname: "/w/chat" },
      { id: ConversationId.make("chcv_design"), workspaceId }
    )
  ).toBe(
    "http://localhost:3015/w/chat?workspace=chws_autumn&conversation=chcv_design"
  );
});

test("posting rules read as plain lines", () => {
  expect(
    postingLines({ postingRestricted: false, threadsRestricted: false })
  ).toEqual(["Everyone can post and reply in threads"]);
  expect(
    postingLines({ postingRestricted: true, threadsRestricted: false })
  ).toEqual(["Only some people can post", "Everyone can reply in threads"]);
});

test("the created line names the person and the day, whichever is known", () => {
  const createdAt = new Date("2025-03-12T10:00:00Z");
  expect(createdLine({ createdBy: charlie, createdAt })).toBe(
    "Charlie Lamb on 12 March 2025"
  );
  expect(createdLine({ createdBy: null, createdAt })).toBe("12 March 2025");
  expect(createdLine(null)).toBeNull();
});

describe("external members", () => {
  test("only members of a non-home org are external", () => {
    expect(externalOrg(ana, orgs)?.name).toBe("Northwind");
    expect(externalOrg(maya, orgs)).toBeNull();
  });

  test("a sidebar row collects companies from its DM and group members", () => {
    const members = new Map(
      [charlie, ana, maya].map((entry) => [entry.externalId, entry] as const)
    );
    const names = (
      dmMemberId: ExternalId | null,
      groupMemberIds?: readonly ExternalId[]
    ) =>
      rowExternalOrgs(
        { conversation: { dmMemberId }, groupMemberIds },
        members,
        orgs
      ).map((entry) => entry.name);
    expect(names(ana.externalId)).toEqual(["Northwind"]);
    expect(names(maya.externalId)).toEqual([]);
    expect(names(null, [charlie.externalId, ana.externalId])).toEqual([
      "Northwind",
    ]);
    expect(names(null)).toEqual([]);
  });

  test("members split into the home org and each external org", () => {
    expect(
      memberGroups([charlie, ana, maya], orgs).map((group) => ({
        label: group.label,
        names: group.members.map((entry) => entry.name),
      }))
    ).toEqual([
      { label: "Autumn · 2", names: ["Charlie Lamb", "Maya Chen"] },
      { label: "Northwind · 1", names: ["Ana Ruiz"] },
    ]);
  });

  test("a channel with no external members stays one unlabelled list", () => {
    expect(memberGroups([charlie, maya], orgs)).toEqual([
      { label: null, members: [charlie, maya] },
    ]);
  });
});
