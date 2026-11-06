import { slackCall } from "./slack-sidebar";
import type { SlackState } from "./slack-state";

export const PROJECTS = "Parity Projects";
export const PARKED = "Parity Parked";
export const STARRED_CHANNEL = "C0CBU6N0XKK";
const PROJECT_CHANNELS = ["C0CBSC8428H", "C0CBU6UPZS8", "C0CBK6KQR8V"];
const PARKED_CHANNELS = ["C0CBU6V93RP"];

interface Section {
  readonly channel_section_id: string;
  readonly name: string;
  readonly type: string;
}

interface Prefs {
  readonly prefs: {
    readonly channel_sections?: string;
    readonly sidebar_behavior?: string;
  };
}

const sectionsOf = async (state: SlackState) =>
  (
    await slackCall<{ channel_sections: readonly Section[] }>(
      state,
      "users.channelSections.list"
    )
  ).channel_sections;

const idOf = (sections: readonly Section[], type: string) =>
  sections.find((section) => section.type === type)?.channel_section_id ?? "";

const removeOurs = async (state: SlackState) => {
  for (const section of await sectionsOf(state)) {
    if (section.name === PROJECTS || section.name === PARKED) {
      await slackCall(state, "users.channelSections.delete", {
        channel_section_id: section.channel_section_id,
      });
    }
  }
};

const createSection = async (
  state: SlackState,
  name: string,
  next: string,
  channelIds: readonly string[]
) => {
  const { channel_section_id: id } = await slackCall<{
    channel_section_id: string;
  }>(state, "users.channelSections.create", {
    name,
    emoji: "",
    next_channel_section_id: next,
  });
  await slackCall(state, "users.channelSections.channels.bulkUpdate", {
    insert: JSON.stringify([
      { channel_section_id: id, channel_ids: channelIds },
    ]),
    remove: "[]",
  });
  return id;
};

const isStarred = async (state: SlackState) =>
  (
    await slackCall<{ items: readonly { channel?: string }[] }>(
      state,
      "stars.list",
      { limit: "1000" }
    )
  ).items.some((item) => item.channel === STARRED_CHANNEL);

export const arrangeSlackSidebar = async (state: SlackState) => {
  const { prefs } = await slackCall<Prefs>(state, "users.prefs.get");
  const starred = await isStarred(state);
  await removeOurs(state);
  const builtIns = await sectionsOf(state);
  const parked = await createSection(
    state,
    PARKED,
    idOf(builtIns, "channels"),
    PARKED_CHANNELS
  );
  const projects = await createSection(
    state,
    PROJECTS,
    parked,
    PROJECT_CHANNELS
  );
  if (!starred) {
    await slackCall(state, "stars.add", { channel: STARRED_CHANNEL });
  }
  await slackCall(state, "users.prefs.set", {
    name: "sidebar_behavior",
    value: "hide_read_channels_unless_starred",
  });
  await slackCall(state, "users.prefs.set", {
    name: "channel_sections",
    value: JSON.stringify({
      [idOf(builtIns, "stars")]: { sidebar: "active" },
      [projects]: { sidebar: "all", sort: "default" },
      [parked]: { sidebar: "all", c: "1" },
      [idOf(builtIns, "channels")]: { sidebar: "hid", sort: "recent" },
      [idOf(builtIns, "direct_messages")]: { sidebar: "all", sort: "default" },
    }),
  });
  return async () => {
    await removeOurs(state);
    if (!starred) {
      await slackCall(state, "stars.remove", { channel: STARRED_CHANNEL });
    }
    await slackCall(state, "users.prefs.set", {
      name: "channel_sections",
      value: prefs.channel_sections ?? "{}",
    });
    await slackCall(state, "users.prefs.set", {
      name: "sidebar_behavior",
      value: prefs.sidebar_behavior ?? "",
    });
  };
};
