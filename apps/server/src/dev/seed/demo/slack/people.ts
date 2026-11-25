import { appMember, id, person } from "@avazal/fixtures/chat-board-builders";
import {
  BILLING_APP,
  COMPANIES,
  COMPANY,
  charlie,
  contacts,
  MEMBERS,
  team,
} from "@avazal/fixtures/story";
import type {
  ChatOrg,
  MemberFields,
  Usergroup,
} from "@avazal/schema/chat/chat";

const HOME_ORG = id("E0AUTUMN");

const TIME_ZONES: Record<string, string> = {
  charlie: "Europe/London",
  maya: "Europe/London",
  daniel: "America/New_York",
  priya: "Europe/London",
  sarah: "America/Los_Angeles",
  tom: "Europe/Berlin",
  nvidia: "America/Los_Angeles",
  shopify: "America/Toronto",
  figma: "America/Los_Angeles",
  stripe: "Europe/Dublin",
  vercel: "America/Los_Angeles",
};

const avatarFields = (avatar: string) => ({
  avatarUrl: avatar,
  avatarImages: [
    { url: avatar, width: 48 },
    { url: avatar, width: 128 },
  ],
});

const internal = Object.entries({ charlie, ...team }).map(([key, story]) =>
  person(MEMBERS[key as keyof typeof MEMBERS], story.name, story.title, {
    ...avatarFields(story.avatar),
    email: story.email,
    timeZone: TIME_ZONES[key] ?? "Europe/London",
    admin: key === "charlie",
    status:
      key === "daniel"
        ? { emoji: ":headphones:", text: "Heads down on SCIM", expiresAt: null }
        : null,
  })
);

const slackConnect = contacts.filter((contact) => contact.slackId !== null);

const orgIdOf = (employer: string) => id(`E0${employer.toUpperCase()}`);

const external = slackConnect.map((contact) =>
  person(contact.slackId ?? "", contact.name, contact.title, {
    ...avatarFields(contact.avatar),
    email: contact.email,
    orgExternalId: orgIdOf(contact.employer),
    timeZone: TIME_ZONES[contact.employer] ?? "America/Los_Angeles",
  })
);

const apps: readonly MemberFields[] = [
  { ...appMember("U0AUTUMNBILL", BILLING_APP), avatarUrl: COMPANY.logo },
  { ...appMember("U0GITHUB", "GitHub"), avatarUrl: COMPANIES.github.logo },
  { ...appMember("U0DATADOG", "Datadog"), avatarUrl: COMPANIES.datadog.logo },
  { ...appMember("USLACKBOT", "Slackbot"), kind: "system" },
];

export const members: readonly MemberFields[] = [
  ...internal,
  ...external,
  ...apps,
];

export const orgs: readonly ChatOrg[] = [
  {
    externalId: HOME_ORG,
    name: COMPANY.name,
    domain: COMPANY.domain,
    iconUrl: COMPANY.logo,
    isHome: true,
  },
  ...[...new Set(slackConnect.map((contact) => contact.employer))].map(
    (employer) => ({
      externalId: orgIdOf(employer),
      name: COMPANIES[employer].name,
      domain: COMPANIES[employer].domain,
      iconUrl: COMPANIES[employer].logo,
      isHome: false,
    })
  ),
];

export const usergroups: readonly Usergroup[] = [
  {
    externalId: id("S0DESIGN"),
    handle: "design-team",
    name: "Design team",
    description: "Product design and research",
    memberIds: [MEMBERS.maya, MEMBERS.priya, MEMBERS.charlie].map(id),
  },
  {
    externalId: id("S0ENG"),
    handle: "eng",
    name: "Engineering",
    description: "Everyone who ships code",
    memberIds: [MEMBERS.daniel, MEMBERS.tom, MEMBERS.charlie].map(id),
  },
  {
    externalId: id("S0ONCALL"),
    handle: "oncall",
    name: "On-call",
    description: "This week's primary and backup",
    memberIds: [MEMBERS.tom, MEMBERS.daniel].map(id),
  },
];

export const presence = [
  [MEMBERS.maya, "active"],
  [MEMBERS.daniel, "active"],
  [MEMBERS.priya, "away"],
  [MEMBERS.sarah, "active"],
  [MEMBERS.tom, "active"],
].map(([memberId, state]) => ({
  memberId: id(memberId ?? ""),
  state: state as "active" | "away",
}));

export const emoji = [
  { name: COMPANY.slug, url: COMPANY.logo, aliasFor: null },
  { name: "shipit", url: null, aliasFor: "squirrel" },
];
