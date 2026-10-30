import { ChatDirectory } from "@avazal/chat/chat-directory";
import { ChatLookups } from "@avazal/chat/chat-lookups";
import { ChatOperations } from "@avazal/chat/chat-operations";
import { ChatReads } from "@avazal/chat/chat-reads";
import { ChatMe } from "@avazal/chat-sync/chat-me";
import { ChatUsergroups } from "@avazal/chat-sync/chat-usergroups";
import { MemberResolve } from "@avazal/chat-sync/member-resolve";
import type { MemberStatus } from "@avazal/schema/chat";
import type {
  DndRequest,
  PresenceRequest,
  ProfileRequest,
  ResolveMembersRequest,
} from "@avazal/schema/chat-api";
import { MemberProfile } from "@avazal/schema/chat-api";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type { OperationHeaders } from "@avazal/schema/chat-operation-result";
import { ProfilePhotoRequest } from "@avazal/schema/chat-profile-photo";
import type { UsergroupCommand } from "@avazal/schema/chat-usergroups";
import { UsergroupWriteResult } from "@avazal/schema/chat-usergroups";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect, Schema } from "effect";
import { answeredIn } from "./answered";
import { found } from "./found";
import { journaled } from "./operation";

interface WorkspacePath {
  readonly path: { readonly workspaceId: ChatWorkspaceId };
}

interface MemberRequest {
  readonly path: WorkspacePath["path"] & { readonly memberId: ExternalId };
}

export const chatMember = ({ path }: MemberRequest) =>
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    const directory = yield* ChatDirectory;
    const viewer = yield* found(
      lookups.workspaceViewer(yield* CurrentMember, path.workspaceId)
    );
    return yield* found(directory.profile(viewer, path.memberId));
  }).pipe(
    Effect.withSpan("ChatPeopleApi.member"),
    Effect.annotateLogs({
      workspaceId: path.workspaceId,
      memberId: path.memberId,
    })
  );

interface MembersRequest extends WorkspacePath {
  readonly urlParams: {
    readonly limit?: number | undefined;
    readonly query?: string | undefined;
  };
}

export const chatMembers = ({ path, urlParams }: MembersRequest) =>
  Effect.gen(function* () {
    const reads = yield* ChatReads;
    return yield* found(
      reads.members(
        yield* CurrentMember,
        path.workspaceId,
        urlParams.query ?? "",
        urlParams.limit
      )
    );
  }).pipe(
    Effect.withSpan("ChatPeopleApi.members"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

export const chatResolveMembers = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: ResolveMembersRequest }) =>
  Effect.gen(function* () {
    const lookups = yield* ChatLookups;
    yield* found(
      lookups.workspaceViewer(yield* CurrentMember, path.workspaceId)
    );
    const queued = yield* (yield* MemberResolve).request(
      path.workspaceId,
      payload.memberIds
    );
    return { queued };
  }).pipe(
    Effect.withSpan("ChatPeopleApi.resolveMembers"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

export const chatUsergroups = ({ path }: WorkspacePath) =>
  Effect.gen(function* () {
    const directory = yield* ChatDirectory;
    return yield* found(
      directory.usergroups(yield* CurrentMember, path.workspaceId)
    );
  }).pipe(
    Effect.withSpan("ChatPeopleApi.usergroups"),
    Effect.annotateLogs({ workspaceId: path.workspaceId })
  );

const answered = answeredIn("ChatPeopleApi");

const me = Effect.zip(ChatMe, CurrentMember);

export const chatSetStatus = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: MemberStatus }) =>
  answered(
    "setStatus",
    Effect.flatMap(me, ([chat, session]) =>
      chat.setStatus(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatSetDnd = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: DndRequest }) =>
  answered(
    "setDnd",
    Effect.flatMap(me, ([chat, session]) =>
      chat.setDnd(session, path.workspaceId, payload.until)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatSetPresence = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: PresenceRequest }) =>
  answered(
    "setPresence",
    Effect.flatMap(me, ([chat, session]) =>
      chat.setPresence(session, path.workspaceId, payload.state)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatSetProfile = ({
  path,
  payload,
}: WorkspacePath & { readonly payload: ProfileRequest }) =>
  answered(
    "setProfile",
    Effect.flatMap(me, ([chat, session]) =>
      chat.setProfile(session, path.workspaceId, payload)
    )
  ).pipe(Effect.annotateLogs(path));

export const chatWriteUsergroup = ({
  path,
  payload,
  headers,
}: WorkspacePath & {
  readonly payload: UsergroupCommand;
  readonly headers?: OperationHeaders;
}) =>
  answered(
    "writeUsergroup",
    Effect.gen(function* () {
      const session = yield* CurrentMember;
      const chat = yield* ChatUsergroups;
      return yield* journaled(
        session,
        path,
        headers,
        "usergroup",
        payload,
        UsergroupWriteResult,
        chat.write(session, path.workspaceId, payload)
      );
    })
  );

export const chatSetPhoto = ({
  path,
  payload,
  headers,
}: WorkspacePath & {
  readonly payload: ProfilePhotoRequest;
  readonly headers?: OperationHeaders;
}) =>
  answered(
    "setPhoto",
    Effect.flatMap(me, ([chat, session]) =>
      journaled(
        session,
        path,
        headers,
        "profilePhoto",
        Schema.encodeSync(ProfilePhotoRequest)(payload),
        MemberProfile,
        chat.setPhoto(session, path.workspaceId, payload)
      )
    )
  );

export const chatOperationReceipt = ({
  path,
}: WorkspacePath & {
  readonly path: WorkspacePath["path"] & { readonly operationId: string };
}) =>
  Effect.gen(function* () {
    const viewer = yield* found(
      (yield* ChatLookups).workspaceViewer(
        yield* CurrentMember,
        path.workspaceId
      )
    );
    return yield* found(
      (yield* ChatOperations).receipt(viewer, path.operationId)
    );
  }).pipe(Effect.withSpan("ChatPeopleApi.operationReceipt"));
