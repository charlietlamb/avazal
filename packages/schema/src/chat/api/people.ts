import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { Member, MemberStatus, Usergroup } from "../chat";
import {
  ConnectCommand,
  ConnectInvites,
  ConnectResult,
} from "../connections/connect";
import { ExternalId } from "../ids";
import {
  OperationHeaders,
  OperationId,
  OperationReceipt,
} from "../operations/operation-result";
import { ProfilePhotoRequest } from "../profile-photo";
import { UsergroupCommand, UsergroupWriteResult } from "../usergroups";
import { ChatRejected, WorkspacePath } from "./chat";
import { MemberProfile } from "./read";

const MemberLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, 1000)
);

export const UsergroupPage = Schema.Struct({
  usergroups: Schema.Array(Usergroup),
  members: Schema.Array(Member),
});
export type UsergroupPage = typeof UsergroupPage.Type;

export const Affinity = Schema.Struct({
  key: Schema.String,
  score: Schema.Number,
});
export type Affinity = typeof Affinity.Type;

export const DndRequest = Schema.Struct({ until: Schema.NullOr(Schema.Date) });
export type DndRequest = typeof DndRequest.Type;

export const ManualPresence = Schema.Literal("auto", "away");
export type ManualPresence = typeof ManualPresence.Type;

export const PresenceRequest = Schema.Struct({ state: ManualPresence });
export type PresenceRequest = typeof PresenceRequest.Type;

export const ProfileRequest = Schema.Struct({
  name: Schema.optional(Schema.String.pipe(Schema.minLength(1))),
  displayName: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  pronouns: Schema.optional(Schema.String),
});
export type ProfileRequest = typeof ProfileRequest.Type;

export const ResolveMembersRequest = Schema.Struct({
  memberIds: Schema.Array(ExternalId).pipe(Schema.maxItems(100)),
});
export type ResolveMembersRequest = typeof ResolveMembersRequest.Type;

export const ResolveMembersResult = Schema.Struct({
  queued: Schema.NonNegativeInt,
});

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
      .setPath(Schema.Struct({ ...WorkspacePath.fields, memberId: ExternalId }))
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
