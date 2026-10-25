import type { MessageAuthor } from "@avazal/schema/chat-message";
import type { SlackMessage } from "../schemas/message";
import { nonEmpty, toId } from "./ids";

const APP_NAME = "App";

const appAuthor = (message: SlackMessage): MessageAuthor | null => {
  const appId = toId(
    message.app_id ?? message.bot_profile?.app_id ?? message.bot_id
  );
  if (appId === null) {
    return null;
  }
  const icons = message.icons ?? {};
  const profileIcons = message.bot_profile?.icons ?? {};
  return {
    _tag: "App",
    appId,
    name:
      nonEmpty(message.username) ??
      nonEmpty(message.bot_profile?.name) ??
      APP_NAME,
    iconUrl: icons.image_48 ?? icons.image_72 ?? profileIcons.image_48 ?? null,
    iconEmoji: nonEmpty(icons.emoji),
    memberId: toId(message.user),
  };
};

const isApp = (message: SlackMessage) =>
  message.bot_id !== undefined || message.subtype === "bot_message";

export const messageAuthor = (message: SlackMessage): MessageAuthor => {
  const app = isApp(message) ? appAuthor(message) : null;
  if (app !== null) {
    return app;
  }
  const memberId = toId(message.user);
  return memberId === null ? { _tag: "Unknown" } : { _tag: "Member", memberId };
};
