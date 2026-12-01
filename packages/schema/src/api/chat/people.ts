import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected, WorkspacePath } from "../../chat/api/chat";
import {
  Affinity,
  DndRequest,
  PresenceRequest,
  ProfileRequest,
  ResolveMembersRequest,
  ResolveMembersResult,
  UsergroupPage,
} from "../../chat/api/people";
import { MemberProfile } from "../../chat/api/read";
import { Member, MemberStatus } from "../../chat/chat";
import {
  ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "../../chat/connections/connect";
import { SlackMemberId } from "../../chat/ids";
import {
  OperationHeaders,
  OperationId,
  OperationReceipt,
} from "../../chat/operations/operation-result";
import { ProfilePhotoRequest } from "../../chat/profile-photo";
import { UsergroupCommand, UsergroupWriteResult } from "../../chat/usergroups";
import { Authentication } from "../authentication";

const MemberLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, 1000)
);

export class ChatPeopleApi extends HttpApiGroup.make("chatPeople")
  .add(
    HttpApiEndpoint.get(
      "connectInvites",
      "/v1/chat/workspaces/:workspaceId/connect-invites"
    )
      .setPath(WorkspacePath)
      .setUrlParams(
        Schema.Struct({
          cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(512))),
        })
      )
      .addSuccess(ConnectInvites)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "connectWrite",
      "/v1/chat/workspaces/:workspaceId/connect-invites"
    )
      .setPath(WorkspacePath)
      .setHeaders(OperationHeaders)
      .setPayload(ConnectCommand)
      .addSuccess(ConnectResult)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "operationReceipt",
      "/v1/chat/workspaces/:workspaceId/operations/:operationId"
    )
      .setPath(
        Schema.Struct({ ...WorkspacePath.fields, operationId: OperationId })
      )
      .addSuccess(OperationReceipt)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("setPhoto", "/v1/chat/workspaces/:workspaceId/me/photo")
      .setHeaders(OperationHeaders)
      .setPath(WorkspacePath)
      .setPayload(ProfilePhotoRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "member",
      "/v1/chat/workspaces/:workspaceId/members/:memberId"
    )
      .setPath(
        Schema.Struct({ ...WorkspacePath.fields, memberId: SlackMemberId })
      )
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("members", "/v1/chat/workspaces/:workspaceId/members")
      .setPath(WorkspacePath)
      .setUrlParams(
        Schema.Struct({
          query: Schema.optional(Schema.String),
          limit: Schema.optional(MemberLimit),
        })
      )
      .addSuccess(Schema.Array(Member))
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("affinity", "/v1/chat/workspaces/:workspaceId/affinity")
      .setPath(WorkspacePath)
      .addSuccess(Schema.Array(Affinity))
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "resolveMembers",
      "/v1/chat/workspaces/:workspaceId/members/resolve"
    )
      .setPath(WorkspacePath)
      .setPayload(ResolveMembersRequest)
      .addSuccess(ResolveMembersResult)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "usergroups",
      "/v1/chat/workspaces/:workspaceId/usergroups"
    )
      .setPath(WorkspacePath)
      .addSuccess(UsergroupPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "writeUsergroup",
      "/v1/chat/workspaces/:workspaceId/usergroups"
    )
      .setHeaders(OperationHeaders)
      .setPath(WorkspacePath)
      .setPayload(UsergroupCommand)
      .addSuccess(UsergroupWriteResult)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "setStatus",
      "/v1/chat/workspaces/:workspaceId/me/status"
    )
      .setPath(WorkspacePath)
      .setPayload(MemberStatus)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put("setDnd", "/v1/chat/workspaces/:workspaceId/me/dnd")
      .setPath(WorkspacePath)
      .setPayload(DndRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "setPresence",
      "/v1/chat/workspaces/:workspaceId/me/presence"
    )
      .setPath(WorkspacePath)
      .setPayload(PresenceRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "setProfile",
      "/v1/chat/workspaces/:workspaceId/me/profile"
    )
      .setPath(WorkspacePath)
      .setPayload(ProfileRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(Authentication) {}
