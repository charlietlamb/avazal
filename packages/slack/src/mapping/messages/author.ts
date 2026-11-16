import type { MessageAuthor } from "@avazal/schema/chat/messages/message";
import type { SlackMessage } from "../../schemas/messages/message";
import { nonEmpty, toId } from "../ids";

const APP_NAME = "App";

const ICON_SIZES = [
  "image_original",
  "image_1024",
  "image_512",
  "image_192",
  "image_132",
  "image_88",
  "image_72",
  "image_68",
  "image_64",
  "image_48",
  "image_36",
] as const;

const largestIcon = (icons: Readonly<Record<string, string>>): string | null =>
  ICON_SIZES.map((size) => nonEmpty(icons[size])).find((url) => url !== null) ??
  null;

const rootProfile = (message: SlackMessage) => {
  const profile = message.root?.bot_profile;
  return profile?.id === message.bot_id ? profile : undefined;
};

const appAuthor = (message: SlackMessage): MessageAuthor | null => {
  const profile = message.bot_profile ?? rootProfile(message);
  const appId = toId(message.app_id ?? profile?.app_id ?? message.bot_id);
  if (appId === null) {
    return null;
  }
  const icons = message.icons ?? {};
  const profileIcons = profile?.icons ?? {};
  return {
    _tag: "App",
    appId,
    name: nonEmpty(message.username) ?? nonEmpty(profile?.name) ?? APP_NAME,
    iconUrl: largestIcon(icons) ?? largestIcon(profileIcons),
    iconEmoji: nonEmpty(icons.emoji),
    memberId: toId(message.user),
  };
};

const shownAsPerson = (message: SlackMessage) =>
  message.user !== undefined && message.display_as_bot === false;

const isApp = (message: SlackMessage) =>
  message.subtype === "bot_message" ||
  (message.bot_id !== undefined && !shownAsPerson(message));

export const messageAuthor = (message: SlackMessage): MessageAuthor => {
  const app = isApp(message) ? appAuthor(message) : null;
  if (app !== null) {
    return app;
  }
  const memberId = toId(message.user);
  return memberId === null ? { _tag: "Unknown" } : { _tag: "Member", memberId };
};
