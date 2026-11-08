import type { DirectoryChannel } from "@avazal/schema/chat/api/channels";
import type { MemberProfile } from "@avazal/schema/chat/api/read";
import type { Member, Usergroup } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";

const WORKSPACE = ChatWorkspaceId.make("chws_placeholder");
const NAMES = ["Placeholder Name", "Short Name", "A Longer Placeholder"];
const TITLES = ["Placeholder title", "Title", "A longer placeholder title"];
const COUNT = 10;
const CHANNEL_COUNT = 8;
const GROUP_COUNT = 4;

const pick = (list: readonly string[], index: number) =>
  list[index % list.length] ?? "";

const placeholderMember = (index: number): Member => ({
  workspaceId: WORKSPACE,
  externalId: ExternalId.make(`placeholder-${index}`),
  orgExternalId: null,
  kind: "person",
  name: pick(NAMES, index),
  displayName: null,
  title: pick(TITLES, index),
  email: "placeholder@example.com",
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

export const PLACEHOLDER_PEOPLE: readonly Member[] = Array.from(
  { length: COUNT },
  (_, index) => placeholderMember(index)
);

export const PLACEHOLDER_CHANNELS: readonly DirectoryChannel[] = Array.from(
  { length: CHANNEL_COUNT },
  (_, index) => ({
    memberCount: 10,
    joined: true,
    conversation: {
      id: ConversationId.make(`chcv_placeholder-${index}`),
      workspaceId: WORKSPACE,
      externalId: ExternalId.make(`placeholder-${index}`),
      kind: "channel",
      name: pick(["placeholder", "channel-name", "longer-channel"], index),
      topic: null,
      purpose: pick(
        [
          "A placeholder purpose line",
          "Purpose",
          "A longer placeholder purpose",
        ],
        index
      ),
      dmMemberId: null,
      shared: "none",
      archived: false,
      readOnly: false,
      postingRestricted: false,
      threadsRestricted: false,
      tabs: [],
      huddle: null,
      latestMessageAt: null,
    },
  })
);

export const PLACEHOLDER_GROUPS: readonly Usergroup[] = Array.from(
  { length: GROUP_COUNT },
  (_, index) => ({
    externalId: ExternalId.make(`placeholder-${index}`),
    handle: "placeholder",
    name: pick(NAMES, index),
    description: "A placeholder description",
    memberIds: [],
  })
);

export const placeholderProfile = (memberId: ExternalId): MemberProfile => ({
  member: { ...placeholderMember(0), externalId: memberId },
  presence: null,
});
