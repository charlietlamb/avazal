import type { SlackEvent } from "../events/slack-events";
import { messageKey } from "../mapping/message-mapping";
import { isPosted } from "../mapping/slack-adapter";

export interface Own {
  readonly apiAppId: string;
  readonly botUserId: string;
}

export type Control =
  | {
      readonly _tag: "delete";
      readonly author: string | undefined;
      readonly channel: string;
      readonly ts: string;
    }
  | { readonly _tag: "shred"; readonly channel: string }
  | { readonly _tag: "failClosed"; readonly channel: string }
  | {
      readonly _tag: "pause";
      readonly channel: string;
      readonly reason: "shared" | "unshared" | "archived";
    }
  | { readonly _tag: "botRemoved"; readonly channel: string }
  | { readonly _tag: "botJoined"; readonly channel: string }
  | {
      readonly _tag: "change";
      readonly change: "renamed" | "archived" | "unarchived";
      readonly channel: string;
      readonly name: string | undefined;
      readonly user: string | undefined;
    }
  | { readonly _tag: "homeOpened"; readonly user: string }
  | { readonly _tag: "uninstall" };

export interface Plan {
  readonly channel: string | undefined;
  readonly controls: readonly Control[];
  readonly messageKeys: readonly string[] | undefined;
}

const nothing: Plan = {
  channel: undefined,
  controls: [],
  messageKeys: undefined,
};

const control = (channel: string, ...controls: Control[]): Plan => ({
  channel,
  controls,
  messageKeys: undefined,
});

const stored = (
  channel: string,
  messageKeys: readonly string[],
  ...controls: Control[]
): Plan => ({ channel, controls, messageKeys });

const isOwn = (
  message: { readonly user?: string; readonly app_id?: string },
  own: Own
) => message.user === own.botUserId || message.app_id === own.apiAppId;

const planMessage = (
  event: Extract<SlackEvent, { type: "message" }>,
  own: Own
): Plan => {
  const { channel } = event;
  if (event.subtype === "message_deleted") {
    return event.deleted_ts === undefined
      ? nothing
      : control(channel, {
          _tag: "delete",
          channel,
          ts: event.deleted_ts,
          author: event.previous_message?.user,
        });
  }
  if (event.subtype === "channel_convert_to_private") {
    return control(channel, { _tag: "failClosed", channel });
  }
  if (event.channel_type !== undefined && event.channel_type !== "channel") {
    return control(channel, { _tag: "failClosed", channel });
  }
  if (event.is_ext_shared_channel === true) {
    return control(channel, { _tag: "pause", channel, reason: "shared" });
  }
  if (event.subtype === "message_changed") {
    const edited = event.message;
    if (edited === undefined || isOwn(edited, own)) {
      return nothing;
    }
    return edited.subtype === "tombstone"
      ? control(channel, {
          _tag: "delete",
          channel,
          ts: edited.ts,
          author: event.previous_message?.user ?? edited.user,
        })
      : stored(channel, [messageKey(channel, edited.ts)]);
  }
  return isPosted(event.subtype) && !isOwn(event, own)
    ? stored(channel, [messageKey(channel, event.ts)])
    : nothing;
};

export const planOf = (event: SlackEvent, own: Own): Plan => {
  switch (event.type) {
    case "message":
      return planMessage(event, own);
    case "channel_rename":
      return control(event.channel.id, {
        _tag: "change",
        change: "renamed",
        channel: event.channel.id,
        name: event.channel.name,
        user: undefined,
      });
    case "channel_archive":
      return control(
        event.channel,
        {
          _tag: "change",
          change: "archived",
          channel: event.channel,
          name: undefined,
          user: event.user,
        },
        { _tag: "pause", channel: event.channel, reason: "archived" }
      );
    case "channel_unarchive":
      return control(event.channel, {
        _tag: "change",
        change: "unarchived",
        channel: event.channel,
        name: undefined,
        user: event.user,
      });
    case "channel_deleted":
      return control(event.channel, { _tag: "shred", channel: event.channel });
    case "channel_left":
      return control(event.channel, {
        _tag: "botRemoved",
        channel: event.channel,
      });
    case "channel_shared":
      return control(event.channel, {
        _tag: "pause",
        channel: event.channel,
        reason: "shared",
      });
    case "channel_unshared":
      return control(event.channel, {
        _tag: "pause",
        channel: event.channel,
        reason: "unshared",
      });
    case "member_joined_channel":
      return event.user === own.botUserId
        ? control(event.channel, {
            _tag: "botJoined",
            channel: event.channel,
          })
        : nothing;
    case "app_home_opened":
      return {
        ...nothing,
        controls: [{ _tag: "homeOpened", user: event.user }],
      };
    case "app_uninstalled":
      return { ...nothing, controls: [{ _tag: "uninstall" }] };
    case "tokens_revoked":
      return event.tokens.bot?.includes(own.botUserId)
        ? { ...nothing, controls: [{ _tag: "uninstall" }] }
        : nothing;
    default:
      return nothing;
  }
};
