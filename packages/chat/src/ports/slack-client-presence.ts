import {
  kindsWithChannel,
  type NoticeSettings,
} from "@avazal/schema/chat/notices/notice-settings";
import { Context, Effect, Option } from "effect";
import type { NoticeFacts } from "../domain/notices/notice-rules";
import type { Viewer } from "../repositories/db/viewer";

export class SlackClientPresence extends Context.Tag(
  "@avazal/chat/SlackClientPresence"
)<
  SlackClientPresence,
  {
    readonly isActive: (viewer: Viewer) => Effect.Effect<boolean>;
    readonly isOpen: (viewer: Viewer) => Effect.Effect<boolean>;
  }
>() {}

const SLACK_OPEN_KINDS = kindsWithChannel("slackOpen");

export const slackPresenceForNotices = (
  presence: Option.Option<SlackClientPresence["Type"]>,
  viewer: Viewer,
  notices: NoticeSettings,
  messages: readonly { readonly facts: NoticeFacts }[]
) =>
  Effect.gen(function* () {
    if (Option.isNone(presence) || messages.length === 0) {
      return { slackOpen: false, slackActive: false };
    }
    const slackOpen =
      SLACK_OPEN_KINDS.some((kind) => !notices[kind].slackOpen) &&
      (yield* presence.value.isOpen(viewer));
    const slackActive =
      messages.some(({ facts }) => facts.mention === "here" && !facts.reply) &&
      (yield* presence.value.isActive(viewer));
    return { slackOpen, slackActive };
  });
