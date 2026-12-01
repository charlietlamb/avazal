import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatPeopleApi } from "../api/chat/people";
import {
  DndRequest,
  PresenceRequest,
  ProfileRequest,
} from "../chat/api/people";
import { Member, MemberStatus, Usergroup } from "../chat/chat";
import { SlackMemberId } from "../chat/ids";
import { AgentAuthentication } from "./agent-authentication";
import { WorkspaceRef } from "./chat";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const WORKSPACE = "workspaceId comes from workspaces_list.";

export class PublicPeopleApi extends HttpApiGroup.make("people")
  .add(
    rpcList("people", "list", endpointOf(ChatPeopleApi, "members"), {
      scope: "chat:read",
      risk: "read",
      summary: "Find people in a Slack workspace",
      description: `People in a workspace, matched by name, display name or email when query is set. Each externalId is the Slack member id other tools take as memberId. ${WORKSPACE}`,
      item: Member,
      filters: {
        ...WorkspaceRef.fields,
        query: Schema.optional(Schema.String),
      },
    })
  )
  .add(
    rpcFrom("people", "get", endpointOf(ChatPeopleApi, "member"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a person's Slack profile",
      resource: "people",
      description: `One person's profile, status, time zone and whether they are active now. memberId is a Slack member id from people_list or any message's author. ${WORKSPACE}`,
    }).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, memberId: SlackMemberId })
    )
  )
  .middleware(AgentAuthentication) {}

export class PublicUsergroupsApi extends HttpApiGroup.make("usergroups")
  .add(
    rpcList("usergroups", "list", endpointOf(ChatPeopleApi, "usergroups"), {
      scope: "chat:read",
      risk: "read",
      summary: "List user groups",
      description: `A workspace's user groups, such as @design, with their handles and member ids. ${WORKSPACE}`,
      item: Usergroup,
      filters: WorkspaceRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicProfileApi extends HttpApiGroup.make("profile")
  .add(
    rpcFrom("profile", "set_status", endpointOf(ChatPeopleApi, "setStatus"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Set my Slack status",
      description: `Sets the status everyone sees next to your name: emoji is a Slack name with colons such as :palm_tree:, or null; expiresAt is an ISO date-time or null to keep it. Clear it with empty text and a null emoji. ${WORKSPACE}`,
    }).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, ...MemberStatus.fields })
    )
  )
  .add(
    rpcFrom("profile", "set_dnd", endpointOf(ChatPeopleApi, "setDnd"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Pause my notifications",
      description: `Turns on do not disturb until an ISO date-time, or turns it off with null. Others see that you are not being notified. ${WORKSPACE}`,
    }).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, ...DndRequest.fields })
    )
  )
  .add(
    rpcFrom(
      "profile",
      "set_presence",
      endpointOf(ChatPeopleApi, "setPresence"),
      {
        scope: "chat:write",
        risk: "outward",
        summary: "Set me active or away",
        description: `Sets whether others see you as away, or back to automatic. ${WORKSPACE}`,
      }
    ).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, ...PresenceRequest.fields })
    )
  )
  .add(
    rpcFrom("profile", "update", endpointOf(ChatPeopleApi, "setProfile"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Edit my Slack profile",
      description: `Changes your full name, display name, title or pronouns; fields you leave out stay as they are. ${WORKSPACE}`,
    }).setPayload(
      Schema.Struct({ ...WorkspaceRef.fields, ...ProfileRequest.fields })
    )
  )
  .middleware(AgentAuthentication) {}
