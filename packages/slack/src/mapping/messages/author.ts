import { AgentIdentityId } from "@avazal/schema/agents/identity";
import type { MessageAuthor } from "@avazal/schema/chat/messages/message";
import { Option, Schema } from "effect";
import type { SlackMessage } from "../../schemas/messages/message";
import { nonEmpty, toId } from "../ids";
import { IDENTITY_EVENT } from "./post-params";

const APP_NAME = "App";
const SLACKBOT_ID = "USLACKBOT";
const SLACKBOT_ICON = "https://a.slack-edge.com/80588/img/slackbot_72.png";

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

const decodeIdentityId = Schema.decodeUnknownOption(AgentIdentityId);

const identityOf = (message: SlackMessage) =>
  message.metadata?.event_type === IDENTITY_EVENT
    ? Option.getOrUndefined(
        decodeIdentityId(message.metadata.event_payload?.identity_id)
      )
    : undefined;

const appAuthor = (message: SlackMessage): MessageAuthor | null => {
  const slackbot = message.user === SLACKBOT_ID;
  const profile = message.bot_profile ?? rootProfile(message);
  const appId = toId(
    message.app_id ??
      profile?.app_id ??
      message.bot_id ??
      (slackbot ? SLACKBOT_ID : undefined)
  );
  if (appId === null) {
    return null;
  }
  const icons = message.icons ?? {};
  const profileIcons = profile?.icons ?? {};
  const identityId = identityOf(message);
  const botId = toId(message.bot_id ?? profile?.id);
  return {
    ...(identityId === undefined ? {} : { identityId }),
    ...(botId === null ? {} : { botId }),
    _tag: "App",
    appId,
    name: slackbot
      ? "Slackbot"
      : (nonEmpty(message.username) ?? nonEmpty(profile?.name) ?? APP_NAME),
    iconUrl:
      largestIcon(icons) ??
      largestIcon(profileIcons) ??
      (slackbot ? SLACKBOT_ICON : null),
    iconEmoji: nonEmpty(icons.emoji),
    memberId: toId(message.user),
  };
};

const shownAsPerson = (message: SlackMessage) =>
  message.user !== undefined && message.display_as_bot === false;

const isApp = (message: SlackMessage) =>
  message.user === SLACKBOT_ID ||
  message.subtype === "bot_message" ||
  (message.bot_id !== undefined && !shownAsPerson(message));

export const messageAuthor = (message: SlackMessage): MessageAuthor => {
  const app = isApp(message) ? appAuthor(message) : null;
  if (app !== null) {
    return app;
  }
  const memberId = toId(message.user);
  const identityId = identityOf(message);
  if (memberId === null) {
    return { _tag: "Unknown" };
  }
  return identityId === undefined
    ? { _tag: "Member", memberId }
    : { _tag: "Member", memberId, identityId };
};
