import type { ChatChange } from "@avazal/chat/domain/changes";
import {
  DndEvent,
  EmojiChangedEvent,
  FileDeletedEvent,
  FileRefEvent,
  HuddleEvent,
  TokensRevokedEvent,
  UserEvent,
} from "../../schemas/events/inner-events";
import { dndSeen } from "../dnd";
import { memberChanges } from "../member";
import { chatEmoji } from "../rich-text/emoji";
import { epochSecondsToDate, tsToDate } from "../ts";
import {
  changesOnly,
  decoded,
  type EventHandler,
  followUpsOnly,
  UNDECODABLE,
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

const dndChanged = decoded(DndEvent, (event, { eventTime }) => {
  if (event.event_ts !== undefined) {
    return changesOnly([
      dndSeen(event.user, event.dnd_status, tsToDate(event.event_ts)),
    ]);
  }
  return eventTime === undefined
    ? UNDECODABLE
    : changesOnly([
        dndSeen(event.user, event.dnd_status, epochSecondsToDate(eventTime)),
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
