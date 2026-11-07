import type { ChatChange } from "@avazal/chat/domain/changes";
import {
  DndEvent,
  type DndStatus,
  EmojiChangedEvent,
  FileDeletedEvent,
  FileRefEvent,
  HuddleEvent,
  TokensRevokedEvent,
  UserEvent,
} from "../../schemas/events/inner-events";
import { memberChanges } from "../member";
import { chatEmoji } from "../rich-text/emoji";
import { epochSecondsToDate, tsToDate } from "../ts";
import {
  changesOnly,
  decoded,
  type EventHandler,
  followUpsOnly,
} from "./event-handler";

const IN_A_HUDDLE = "in_a_huddle";

const fileDeleted = decoded(FileDeletedEvent, (event) =>
  changesOnly([
    {
      _tag: "FileDeleted",
      fileId: event.file_id,
      deletedAt: tsToDate(event.event_ts),
    },
  ])
);

const fileRefetch = decoded(FileRefEvent, (event) =>
  followUpsOnly([{ _tag: "FetchFile", fileId: event.file_id }])
);

const fileChanged = decoded(FileRefEvent, (event) =>
  followUpsOnly([
    {
      _tag: "FetchFile",
      fileId: event.file_id,
      ...(event.user_id === undefined ? {} : { editorId: event.user_id }),
    },
  ])
);

const memberChanged = decoded(UserEvent, (event) =>
  changesOnly(memberChanges(event.user))
);

const huddleChanged = decoded(HuddleEvent, (event) =>
  changesOnly([
    {
      _tag: "PresenceSeen",
      memberId: event.user.id,
      inCall: event.user.profile?.huddle_state === IN_A_HUDDLE,
      at: tsToDate(event.event_ts),
    },
  ])
);

const snoozeUntil = (status: DndStatus, now: number): number | null =>
  status.snooze_enabled === true &&
  status.snooze_endtime !== undefined &&
  status.snooze_endtime > now
    ? status.snooze_endtime
    : null;

const scheduledUntil = (status: DndStatus, now: number): number | null => {
  const start = status.next_dnd_start_ts;
  const end = status.next_dnd_end_ts;
  return status.dnd_enabled === true &&
    start !== undefined &&
    end !== undefined &&
    start <= now &&
    now < end
    ? end
    : null;
};

const dndUntil = (status: DndStatus, at: Date): Date | null => {
  const now = at.getTime() / 1000;
  const until = snoozeUntil(status, now) ?? scheduledUntil(status, now);
  return until === null ? null : epochSecondsToDate(until);
};

const dndChanged = decoded(DndEvent, (event) => {
  const at = tsToDate(event.event_ts);
  return changesOnly([
    {
      _tag: "PresenceSeen",
      memberId: event.user,
      dndUntil: dndUntil(event.dnd_status, at),
      at,
    },
  ]);
});

const emojiChange = (event: typeof EmojiChangedEvent.Type): ChatChange => {
  switch (event.subtype) {
    case "add":
      return {
        _tag: "EmojiChanged",
        added: [chatEmoji(event.name, event.value)],
        removed: [],
      };
    case "remove":
      return { _tag: "EmojiChanged", added: [], removed: event.names };
    case "rename":
      return {
        _tag: "EmojiChanged",
        added: [chatEmoji(event.new_name, event.value)],
        removed: [event.old_name],
      };
    default:
      return event satisfies never;
  }
};

const emojiChanged = decoded(EmojiChangedEvent, (event) =>
  changesOnly([emojiChange(event)])
);

const tokensRevoked = decoded(TokensRevokedEvent, (event) =>
  followUpsOnly([{ _tag: "RevokeMembers", memberIds: event.tokens.oauth }])
);

const usergroupsChanged: EventHandler = () =>
  followUpsOnly([{ _tag: "FetchUsergroups" }]);

const teamChanged: EventHandler = () =>
  followUpsOnly([{ _tag: "RefreshTeam" }]);

export const WORKSPACE_EVENTS: Readonly<Record<string, EventHandler>> = {
  file_shared: fileRefetch,
  file_change: fileChanged,
  file_public: fileRefetch,
  file_created: fileRefetch,
  file_unshared: fileRefetch,
  file_deleted: fileDeleted,
  user_change: memberChanged,
  team_join: memberChanged,
  user_status_changed: memberChanged,
  user_profile_changed: memberChanged,
  subteam_created: usergroupsChanged,
  subteam_updated: usergroupsChanged,
  subteam_members_changed: usergroupsChanged,
  subteam_self_added: usergroupsChanged,
  subteam_self_removed: usergroupsChanged,
  team_rename: teamChanged,
  team_domain_change: teamChanged,
  user_huddle_changed: huddleChanged,
  dnd_updated: dndChanged,
  dnd_updated_user: dndChanged,
  emoji_changed: emojiChanged,
  tokens_revoked: tokensRevoked,
  app_uninstalled: () => followUpsOnly([{ _tag: "Uninstalled" }]),
};
