import type { SlackEvent } from "../events/slack-events";
import { messageKey } from "../mapping/message-mapping";
import { isPosted } from "../mapping/slack-adapter";

export type Control =
  | {
      readonly _tag: "delete";
      readonly author: string | undefined;
      readonly channel: string;
      readonly ts: string;
    }
  | { readonly _tag: "shred"; readonly channel: string }
  | { readonly _tag: "restrict"; readonly channel: string }
  | { readonly _tag: "pause"; readonly channel: string }
  | { readonly _tag: "resume"; readonly channel: string }
  | {
      readonly _tag: "membership";
      readonly channel: string;
      readonly joined: boolean;
      readonly users: readonly string[];
    }
  | {
      readonly _tag: "change";
      readonly change: "renamed" | "archived" | "unarchived";
      readonly channel: string;
      readonly name: string | undefined;
      readonly user: string | undefined;
    }
  | { readonly _tag: "revoke"; readonly users: readonly string[] }
  | { readonly _tag: "uninstall" };

export interface Plan {
  readonly channel: string | undefined;
  readonly controls: readonly Control[];
  readonly messageKeys: readonly string[] | undefined;
}

const CAPTURED_TYPES: ReadonlySet<string> = new Set(["channel", "group"]);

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

const planMessage = (event: Extract<SlackEvent, { type: "message" }>): Plan => {
  const { channel } = event;
  if (
    event.channel_type !== undefined &&
    !CAPTURED_TYPES.has(event.channel_type)
  ) {
    return nothing;
  }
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
    return control(channel, { _tag: "restrict", channel });
  }
  const restricted: Control[] =
    event.is_ext_shared_channel === true || event.channel_type === "group"
      ? [{ _tag: "restrict", channel }]
      : [];
  if (event.subtype === "message_changed") {
    const edited = event.message;
    if (edited === undefined) {
      return nothing;
    }
    return edited.subtype === "tombstone"
      ? control(channel, {
          _tag: "delete",
          channel,
          ts: edited.ts,
          author: event.previous_message?.user ?? edited.user,
        })
      : stored(channel, [messageKey(channel, edited.ts)], ...restricted);
  }
  return isPosted(event.subtype)
    ? stored(channel, [messageKey(channel, event.ts)], ...restricted)
    : nothing;
};

const membership = (
  channel: string,
  users: readonly string[],
  joined: boolean
): Plan =>
  users.length === 0
    ? nothing
    : control(channel, { _tag: "membership", channel, joined, users });

const change = (
  channel: string,
  kind: "renamed" | "archived" | "unarchived",
  fields: { readonly name?: string; readonly user?: string | undefined }
): Control => ({
  _tag: "change",
  change: kind,
  channel,
  name: fields.name,
  user: fields.user,
});

export const planOf = (
  event: SlackEvent,
  authorized: readonly string[]
): Plan => {
  switch (event.type) {
    case "message":
      return planMessage(event);
    case "channel_rename":
    case "group_rename":
      return control(
        event.channel.id,
        change(event.channel.id, "renamed", { name: event.channel.name })
      );
    case "channel_archive":
    case "group_archive":
      return control(
        event.channel,
        change(event.channel, "archived", { user: event.user }),
        { _tag: "pause", channel: event.channel }
      );
    case "channel_unarchive":
    case "group_unarchive":
      return control(
        event.channel,
        change(event.channel, "unarchived", { user: event.user }),
        { _tag: "resume", channel: event.channel }
      );
    case "channel_deleted":
    case "group_deleted":
      return control(event.channel, { _tag: "shred", channel: event.channel });
    case "channel_shared":
      return control(event.channel, {
        _tag: "restrict",
        channel: event.channel,
      });
    case "channel_left":
    case "group_left":
      return membership(event.channel, authorized, false);
    case "member_joined_channel":
      return membership(event.channel, [event.user], true);
    case "member_left_channel":
      return membership(event.channel, [event.user], false);
    case "app_uninstalled":
      return { ...nothing, controls: [{ _tag: "uninstall" }] };
    case "tokens_revoked": {
      const users = [
        ...(event.tokens.oauth ?? []),
        ...(event.tokens.bot ?? []),
      ];
      return users.length === 0
        ? nothing
        : { ...nothing, controls: [{ _tag: "revoke", users }] };
    }
    default:
      return nothing;
  }
};
