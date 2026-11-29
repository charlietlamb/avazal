import type {
  FakeConversation,
  FakeTab,
  FakeTeam,
  JsonObject,
  SlackUserJson,
} from "../workspace/workspace-state";

export interface FakeUserInput {
  readonly deleted?: boolean;
  readonly displayName?: string;
  readonly email?: string;
  readonly emailVerified?: boolean;
  readonly id: string;
  readonly isAdmin?: boolean;
  readonly isBot?: boolean;
  readonly isGuest?: boolean;
  readonly name: string;
  readonly realName: string;
  readonly team?: string;
  readonly title?: string;
  readonly tz?: string;
}

const AVATAR_SIZES = [24, 32, 48, 72, 192, 512, 1024, "original"] as const;

const avatars = (id: string) => ({
  ...Object.fromEntries(
    AVATAR_SIZES.map((size) => [
      `image_${size}`,
      `https://avatars.slack-edge.com/fake/${id}_${size}.png`,
    ])
  ),
  is_custom_image: true,
});

export const userJson = (
  team: FakeTeam,
  input: FakeUserInput
): SlackUserJson => {
  const displayName = input.displayName ?? input.name;
  return {
    id: input.id,
    team_id: input.team ?? team.id,
    name: input.name,
    deleted: input.deleted ?? false,
    color: "9f69e7",
    real_name: input.realName,
    tz: input.tz ?? "Europe/London",
    tz_label: "Greenwich Mean Time",
    tz_offset: 0,
    is_admin: input.isAdmin ?? false,
    is_owner: false,
    is_primary_owner: false,
    is_restricted: input.isGuest ?? false,
    is_ultra_restricted: false,
    is_bot: input.isBot ?? false,
    is_app_user: false,
    updated: 1_792_000_000,
    is_email_confirmed: input.emailVerified ?? true,
    who_can_share_contact_card: "EVERYONE",
    profile: {
      title: input.title ?? "",
      phone: "",
      skype: "",
      real_name: input.realName,
      real_name_normalized: input.realName,
      display_name: displayName,
      display_name_normalized: displayName,
      fields: null,
      status_text: "",
      status_emoji: "",
      status_emoji_display_info: [],
      status_expiration: 0,
      avatar_hash: `fake${input.id.toLowerCase()}`,
      ...(input.email === undefined ? {} : { email: input.email }),
      ...avatars(input.id),
      first_name: input.realName.split(" ")[0] ?? input.realName,
      last_name: input.realName.split(" ").slice(1).join(" "),
      team: input.team ?? team.id,
    },
  };
};

export const teamJson = (team: FakeTeam) => ({
  id: team.id,
  name: team.name,
  url: `https://${team.domain}.slack.com/`,
  domain: team.domain,
  email_domain: "",
  icon: team.icon,
  avatar_base_url: "https://ca.slack-edge.com/",
  is_verified: false,
});

export const defaultTeamIcon = (teamId: string): JsonObject => ({
  image_34: `https://avatars.slack-edge.com/fake/${teamId}_34.png`,
  image_44: `https://avatars.slack-edge.com/fake/${teamId}_44.png`,
  image_68: `https://avatars.slack-edge.com/fake/${teamId}_68.png`,
  image_88: `https://avatars.slack-edge.com/fake/${teamId}_88.png`,
  image_102: `https://avatars.slack-edge.com/fake/${teamId}_102.png`,
  image_132: `https://avatars.slack-edge.com/fake/${teamId}_132.png`,
  image_default: true,
});

export const channelTypeOf = (conversation: FakeConversation) => {
  const types = {
    public_channel: "channel",
    private_channel: "group",
    im: "im",
    mpim: "mpim",
  } as const;
  return types[conversation.kind];
};

const textField = (value: string, creator: string) => ({
  value,
  creator: value === "" ? "" : creator,
  last_set: 0,
});

const tabJson = (tab: FakeTab) => ({
  type: tab.type,
  ...(tab.label === undefined ? {} : { label: tab.label }),
  data: { file_id: tab.fileId },
});

const channelJson = (conversation: FakeConversation, teamId: string) => ({
  name: conversation.name,
  name_normalized: conversation.name,
  is_channel: conversation.kind !== "mpim",
  is_group: false,
  is_im: false,
  is_mpim: conversation.kind === "mpim",
  is_private: conversation.kind !== "public_channel",
  is_archived: conversation.archived,
  is_general: conversation.isGeneral,
  is_shared: conversation.externalHost !== null,
  is_ext_shared: conversation.externalHost !== null,
  is_org_shared: false,
  is_pending_ext_shared: false,
  context_team_id: teamId,
  conversation_host_id: conversation.externalHost ?? teamId,
  creator: conversation.creator,
  unlinked: 0,
  topic: textField(conversation.topic, conversation.creator),
  purpose: textField(conversation.purpose, conversation.creator),
  ...(conversation.tabs.length === 0
    ? {}
    : { properties: { tabs: conversation.tabs.map(tabJson) } }),
});

const imJson = (conversation: FakeConversation, callerId: string) => ({
  is_im: true,
  is_org_shared: false,
  is_archived: false,
  user:
    [...conversation.members].find((member) => member !== callerId) ?? callerId,
  is_user_deleted: false,
  priority: 0,
});

export const conversationJson = (
  conversation: FakeConversation,
  teamId: string,
  callerId: string
) => ({
  id: conversation.id,
  created: conversation.created,
  ...(conversation.kind === "im"
    ? imJson(conversation, callerId)
    : channelJson(conversation, teamId)),
  is_member: conversation.members.has(callerId),
});

export const richTextBlocks = (text: string, seed: number) => [
  {
    type: "rich_text",
    block_id: `fk${seed.toString(36).padStart(3, "0")}`,
    elements: [
      {
        type: "rich_text_section",
        elements: [{ type: "text", text }],
      },
    ],
  },
];
