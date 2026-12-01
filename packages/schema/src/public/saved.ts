import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatReadApi } from "../api/chat/read";
import { ChatSavedApi } from "../api/chat/surfaces";
import { ActivityCounts, ActivityItem, ActivityTab } from "../chat/api/read";
import { Conversation, Member } from "../chat/chat";
import {
  ActivityDoneKey,
  LaterCounts,
  LaterItem,
  LaterKey,
  LaterState,
} from "../chat/messages/saved";
import { AgentAuthentication } from "./agent-authentication";
import { WorkspaceRef } from "./chat";
import { PublicMessage } from "./messages";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const IDS =
  "conversationId and messageId come from messages_list, messages_get or this list.";

export const LaterEntry = Schema.Struct({
  ...LaterItem.fields,
  message: Schema.NullOr(PublicMessage),
});

export const ActivityEntry = Schema.Struct({
  ...ActivityItem.fields,
  message: PublicMessage,
  done: Schema.Boolean.annotations({
    description: "Whether you cleared it with activity_done.",
  }),
});

export class PublicLaterApi extends HttpApiGroup.make("later")
  .add(
    rpcList("later", "list", endpointOf(ChatSavedApi, "later"), {
      scope: "chat:read",
      risk: "read",
      summary: "List messages saved for later",
      description:
        "Messages you saved for later in a workspace, with any reminder time. state picks in_progress (the default), completed or archived; counts says how many are in each. workspaceId comes from workspaces_list.",
      item: LaterEntry,
      filters: { ...WorkspaceRef.fields, state: Schema.optional(LaterState) },
      extra: { counts: LaterCounts, members: Schema.Array(Member) },
    })
  )
  .add(
    rpcFrom("later", "save", endpointOf(ChatSavedApi, "saveLater"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Save a message for later",
      description: `Saves a message to your Later list, or updates one already there. Set state to completed or archived to move it, and remindAt to an ISO date-time for a reminder, or null to clear it. ${IDS}`,
    }).setPayload(
      Schema.Struct({
        ...LaterKey.fields,
        state: Schema.optional(LaterState),
        remindAt: Schema.optional(Schema.NullOr(Schema.Date)),
      })
    )
  )
  .add(
    rpcFrom("later", "remove", endpointOf(ChatSavedApi, "deleteLater"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Remove a message from Later",
      description: `Takes a message off your Later list. ${IDS}`,
    }).setPayload(LaterKey)
  )
  .middleware(AgentAuthentication) {}

export class PublicActivityApi extends HttpApiGroup.make("activity")
  .add(
    rpcList("activity", "list", endpointOf(ChatReadApi, "activity"), {
      scope: "chat:read",
      risk: "read",
      summary: "List my mentions, replies and reactions",
      description:
        "Your activity feed in a workspace, newest first: mentions of you, replies in your threads, reactions to your messages and new DMs. tab narrows it to mentions, threads, reactions or dms. workspaceId comes from workspaces_list.",
      item: ActivityEntry,
      filters: { ...WorkspaceRef.fields, tab: Schema.optional(ActivityTab) },
      extra: {
        counts: ActivityCounts,
        conversations: Schema.Array(Conversation),
        members: Schema.Array(Member),
      },
    })
  )
  .add(
    rpcFrom("activity", "done", endpointOf(ChatSavedApi, "markActivityDone"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Clear an activity item",
      description:
        "Marks an activity item done so it leaves your feed. Undo with activity_undone. conversationId and messageId come from the item's message in activity_list.",
    }).setPayload(ActivityDoneKey)
  )
  .add(
    rpcFrom(
      "activity",
      "undone",
      endpointOf(ChatSavedApi, "undoActivityDone"),
      {
        scope: "chat:write",
        risk: "inApp",
        summary: "Bring back a cleared activity item",
        description:
          "Puts an activity item you cleared with activity_done back in your feed. conversationId and messageId come from activity_list.",
      }
    ).setPayload(ActivityDoneKey)
  )
  .middleware(AgentAuthentication) {}
