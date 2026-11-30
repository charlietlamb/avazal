import type { SidebarPage, SidebarRow } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { conversationIdOf } from "@/components/dev/chat/fixtures/chat-fixture-board";

const LARGE_CHANNELS = 5000;
const LARGE_PEOPLE = 20_000;
const LARGE_DMS = 300;
const UNREAD_EVERY = 3;
const MENTION_EVERY = 17;
const MUTED_EVERY = 29;
const MINUTE_MS = 60_000;
const TEAMS = [
  "eng",
  "design",
  "sales",
  "ops",
  "support",
  "growth",
  "data",
  "infra",
  "legal",
  "people",
];
const TOPICS = [
  "alerts",
  "launch",
  "standup",
  "incidents",
  "roadmap",
  "hiring",
  "feedback",
  "pricing",
  "deploys",
  "random",
];
const FIRST = ["Ada", "Bea", "Cal", "Dev", "Eli", "Fay", "Gus", "Hal", "Ivy"];
const LAST = ["Stone", "Ward", "Lake", "Moss", "Park", "Reed", "Shaw", "Vale"];

const pick = (list: readonly string[], index: number) =>
  list[index % list.length] ?? "";

const personAt = (template: Member, index: number): Member => {
  const name = `${pick(FIRST, index)} ${pick(LAST, Math.floor(index / FIRST.length))} ${index}`;
  return {
    ...template,
    externalId: ExternalId.make(`U0LARGE${index}`),
    kind: "person",
    name,
    displayName: name,
    avatarUrl: null,
    avatarImages: [],
    status: null,
  };
};

const counts = (index: number) => {
  const unread = index % UNREAD_EVERY === 0 ? (index % 9) + 1 : 0;
  return {
    unread,
    mentions: unread > 0 && index % MENTION_EVERY === 0 ? 1 : 0,
    muted: index % MUTED_EVERY === 0,
  };
};

const latest = (now: Date, index: number) =>
  new Date(now.getTime() - index * MINUTE_MS);

const channelAt = (
  template: SidebarRow,
  now: Date,
  index: number
): SidebarRow => {
  const externalId = ExternalId.make(`C0LARGE${index}`);
  return {
    ...template,
    ...counts(index),
    closed: false,
    conversation: {
      ...template.conversation,
      id: conversationIdOf(externalId),
      externalId,
      name: `${pick(TEAMS, index)}-${pick(TOPICS, Math.floor(index / TEAMS.length))}-${index}`,
      shared: "none",
      archived: false,
      latestMessageAt: latest(now, index),
    },
  };
};

const directAt = (
  template: SidebarRow,
  member: Member,
  now: Date,
  index: number
): SidebarRow => {
  const externalId = ExternalId.make(`D0LARGE${index}`);
  return {
    ...template,
    ...counts(index),
    muted: false,
    closed: false,
    conversation: {
      ...template.conversation,
      id: conversationIdOf(externalId),
      externalId,
      dmMemberId: member.externalId,
      latestMessageAt: latest(now, index),
    },
  };
};

export const largeSidebar = (page: SidebarPage, now: Date): SidebarPage => {
  const channel = page.rows.find((row) => row.conversation.kind === "channel");
  const direct = page.rows.find((row) => row.conversation.kind === "dm");
  const template = page.members.find((member) => member.kind === "person");
  if (channel === undefined || direct === undefined || template === undefined) {
    return page;
  }
  const people = Array.from({ length: LARGE_PEOPLE }, (_, index) =>
    personAt(template, index)
  );
  return {
    ...page,
    members: [...page.members, ...people],
    rows: [
      ...page.rows,
      ...Array.from({ length: LARGE_CHANNELS }, (_, index) =>
        channelAt(channel, now, index)
      ),
      ...people
        .slice(0, LARGE_DMS)
        .map((member, index) => directAt(direct, member, now, index)),
    ],
  };
};

export const bumpUnread = (page: SidebarPage, step: number): SidebarPage => {
  const at =
    page.rows.length - LARGE_DMS - LARGE_CHANNELS + (step % LARGE_CHANNELS);
  return {
    ...page,
    rows: page.rows.map((row, index) =>
      index === at ? { ...row, unread: row.unread + 1 } : row
    ),
  };
};

export const refetchedRows = (page: SidebarPage): SidebarPage => ({
  ...page,
  rows: page.rows.map((row) => ({
    ...row,
    conversation: {
      ...row.conversation,
      latestMessageAt:
        row.conversation.latestMessageAt &&
        new Date(row.conversation.latestMessageAt.getTime() + 1),
    },
  })),
});
