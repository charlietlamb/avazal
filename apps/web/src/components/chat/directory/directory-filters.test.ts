import { describe, expect, test } from "bun:test";
import type { ChatOrg, Member, Usergroup } from "@avazal/schema/chat";
import type { DirectoryChannel } from "@avazal/schema/chat-channels-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import {
  filterChannels,
  NO_CHANNEL_FILTER,
} from "@/components/chat/directory/channel-filters";
import { filterGroups } from "@/components/chat/directory/group-filters";
import {
  externalOrg,
  filterPeople,
  NO_PEOPLE_FILTER,
  timeZoneOptions,
  titleOptions,
} from "@/components/chat/directory/people-filters";

const WORKSPACE = ChatWorkspaceId.make("chws_test");
const HOME = ExternalId.make("E0HOME");
const PARTNER = ExternalId.make("E0PARTNER");

const member = (name: string, fields: Partial<Member> = {}): Member => ({
  workspaceId: WORKSPACE,
  externalId: ExternalId.make(`U0${name.toUpperCase()}`),
  orgExternalId: HOME,
  kind: "person",
  name,
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
  ...fields,
});

const ORGS: readonly ChatOrg[] = [
  {
    externalId: HOME,
    name: "Autumn",
    domain: null,
    iconUrl: null,
    isHome: true,
  },
  {
    externalId: PARTNER,
    name: "Northwind",
    domain: null,
    iconUrl: null,
    isHome: false,
  },
];

const maya = member("Maya", { title: "Design", timeZone: "Europe/London" });
const dan = member("Dan", { title: "Engineer", admin: true });
const lena = member("Lena", { guest: true, timeZone: "Europe/Berlin" });
const jordan = member("Jordan", { orgExternalId: PARTNER, title: "Design" });
const bot = member("Bot", { kind: "bot" });
const gone = member("Gone", { deleted: true });
const people = [maya, dan, lena, jordan, bot, gone];
const names = (list: readonly Member[]) => list.map((entry) => entry.name);

const group: Usergroup = {
  externalId: ExternalId.make("S0DESIGN"),
  handle: "design-team",
  name: "Design team",
  description: "Product design",
  memberIds: [maya.externalId, jordan.externalId],
};

describe("people directory", () => {
  test("lists active people A to Z, or Z to A", () => {
    expect(names(filterPeople(people, NO_PEOPLE_FILTER, []))).toEqual([
      "Dan",
      "Jordan",
      "Lena",
      "Maya",
    ]);
    expect(
      names(filterPeople(people, { ...NO_PEOPLE_FILTER, sort: "za" }, []))
    ).toEqual(["Maya", "Lena", "Jordan", "Dan"]);
  });

  test("filters by title, zone, account type and user group", () => {
    const only = (patch: Partial<typeof NO_PEOPLE_FILTER>) =>
      names(filterPeople(people, { ...NO_PEOPLE_FILTER, ...patch }, [group]));
    expect(only({ title: "Design" })).toEqual(["Jordan", "Maya"]);
    expect(only({ timeZone: "Europe/Berlin" })).toEqual(["Lena"]);
    expect(only({ account: "admins" })).toEqual(["Dan"]);
    expect(only({ account: "guests" })).toEqual(["Lena"]);
    expect(only({ account: "full" })).toEqual(["Dan", "Jordan", "Maya"]);
    expect(only({ groupId: group.externalId })).toEqual(["Jordan", "Maya"]);
  });

  test("offers each title and zone once, sorted", () => {
    expect(titleOptions(people)).toEqual(["Design", "Engineer"]);
    expect(timeZoneOptions(people)).toEqual(["Europe/Berlin", "Europe/London"]);
  });

  test("external means another org than the home org", () => {
    expect(externalOrg(jordan, ORGS)?.name).toBe("Northwind");
    expect(externalOrg(maya, ORGS)).toBeNull();
    expect(externalOrg(member("Nobody", { orgExternalId: null }), ORGS)).toBe(
      null
    );
    expect(externalOrg(jordan, [])).toBeNull();
  });
});

const channel = (
  name: string,
  memberCount: number,
  fields: {
    readonly archived?: boolean;
    readonly joined?: boolean;
    readonly kind?: "channel" | "private";
    readonly shared?: "none" | "external";
  } = {}
): DirectoryChannel => ({
  memberCount,
  joined: fields.joined ?? true,
  conversation: {
    id: ConversationId.make(`chcv_${name}`),
    workspaceId: WORKSPACE,
    externalId: ExternalId.make(`C0${name.toUpperCase()}`),
    kind: fields.kind ?? "channel",
    name,
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: fields.shared ?? "none",
    archived: fields.archived ?? false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    latestMessageAt: null,
  },
});

const channels = [
  channel("general", 42),
  channel("social", 31, { joined: false }),
  channel("ext-northwind", 9, { shared: "external" }),
  channel("leads", 4, { kind: "private" }),
  channel("pricing-2024", 8, { archived: true, joined: false }),
];
const channelNames = (list: readonly DirectoryChannel[]) =>
  list.map((entry) => entry.conversation.name);

describe("channel directory", () => {
  test("hides archived channels unless asked, most members first", () => {
    expect(channelNames(filterChannels(channels, NO_CHANNEL_FILTER))).toEqual([
      "general",
      "social",
      "ext-northwind",
      "leads",
    ]);
    expect(
      channelNames(
        filterChannels(channels, { ...NO_CHANNEL_FILTER, archived: true })
      )
    ).toContain("pricing-2024");
  });

  test("filters membership, type and sharing", () => {
    const only = (patch: Partial<typeof NO_CHANNEL_FILTER>) =>
      channelNames(
        filterChannels(channels, { ...NO_CHANNEL_FILTER, ...patch })
      );
    expect(only({ membership: "other" })).toEqual(["social"]);
    expect(only({ type: "private" })).toEqual(["leads"]);
    expect(only({ shared: "shared" })).toEqual(["ext-northwind"]);
    expect(only({ shared: "internal", sort: "az" })).toEqual([
      "general",
      "leads",
      "social",
    ]);
    expect(only({ sort: "fewest" })).toEqual([
      "leads",
      "ext-northwind",
      "social",
      "general",
    ]);
  });
});

describe("user group directory", () => {
  const groups: readonly Usergroup[] = [
    group,
    {
      ...group,
      externalId: ExternalId.make("S0ENG"),
      handle: "eng",
      name: "Engineering",
      description: null,
      memberIds: [dan.externalId],
    },
  ];

  test("searches name, handle and description", () => {
    expect(
      filterGroups(groups, "eng", "az").map((entry) => entry.name)
    ).toEqual(["Engineering"]);
    expect(
      filterGroups(groups, "product", "az").map((entry) => entry.name)
    ).toEqual(["Design team"]);
  });

  test("sorts by name or size", () => {
    expect(filterGroups(groups, "", "za").map((entry) => entry.name)).toEqual([
      "Engineering",
      "Design team",
    ]);
    expect(filterGroups(groups, "", "most").map((entry) => entry.name)).toEqual(
      ["Design team", "Engineering"]
    );
  });
});
