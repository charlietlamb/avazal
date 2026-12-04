import { ChatLookups } from "@avazal/chat/repositories/chat-lookups";
import { ChatOperations } from "@avazal/chat/repositories/chat-operations";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { ChatAffinity } from "@avazal/chat/repositories/members/affinity";
import { ChatDirectory } from "@avazal/chat/repositories/members/chat-directory";
import { ChatMe } from "@avazal/chat-sync/services/chat-me";
import { ChatConnectInvites } from "@avazal/chat-sync/services/connections/chat-connect-invites";
import { ChatUsergroups } from "@avazal/chat-sync/services/directory/chat-usergroups";
import { MemberResolve } from "@avazal/chat-sync/services/directory/member-resolve";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { MemberProfile } from "@avazal/schema/chat/api/read";
import { ConnectResult } from "@avazal/schema/chat/connections/connect";
import { ProfilePhotoRequest } from "@avazal/schema/chat/profile-photo";
import { UsergroupWriteResult } from "@avazal/schema/chat/usergroups";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Schema } from "effect";
import { found } from "../../http/api-errors";
import { journaled } from "./messages/operation";
import { answerForMember } from "./member-answer";

const answer = answerForMember("ChatPeopleApi");

export const ChatPeopleApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatPeople",
  (handlers) =>
    Effect.gen(function* () {
      const lookups = yield* ChatLookups;
      const affinity = yield* ChatAffinity;
      const directory = yield* ChatDirectory;
      const reads = yield* ChatReads;
      const resolver = yield* MemberResolve;
      const me = yield* ChatMe;
      const usergroups = yield* ChatUsergroups;
      const operations = yield* ChatOperations;
      const invites = yield* ChatConnectInvites;

      const viewerIn = (
        workspaceId: Parameters<typeof lookups.workspaceViewer>[1]
      ) =>
        Effect.flatMap(CurrentMember, (member) =>
          found(lookups.workspaceViewer(member, workspaceId))
        );

      return handlers
        .handle("member", ({ path }) =>
          viewerIn(path.workspaceId).pipe(
            Effect.flatMap((viewer) =>
              found(directory.profile(viewer, path.memberId))
            ),
            Effect.tap(({ member }) =>
              member.avatarUrl !== null && member.avatarImages.length === 0
                ? resolver.request(path.workspaceId, [path.memberId])
                : Effect.void
            ),
            Effect.withSpan("ChatPeopleApi.member"),
            Effect.annotateLogs(path)
          )
        )
        .handle("members", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(
              reads.members(
                member,
                path.workspaceId,
                urlParams.query ?? "",
                urlParams.limit
              )
            )
          ).pipe(
            Effect.withSpan("ChatPeopleApi.members"),
            Effect.annotateLogs(path)
          )
        )
        .handle("affinity", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(affinity.of(member, path.workspaceId))
          ).pipe(
            Effect.withSpan("ChatPeopleApi.affinity"),
            Effect.annotateLogs(path)
          )
        )
        .handle("resolveMembers", ({ path, payload }) =>
          viewerIn(path.workspaceId).pipe(
            Effect.zipRight(
              resolver.request(path.workspaceId, payload.memberIds)
            ),
            Effect.map((queued) => ({ queued })),
            Effect.withSpan("ChatPeopleApi.resolveMembers"),
            Effect.annotateLogs(path)
          )
        )
        .handle("usergroups", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(directory.usergroups(member, path.workspaceId))
          ).pipe(
            Effect.withSpan("ChatPeopleApi.usergroups"),
            Effect.annotateLogs(path)
          )
        )
        .handle("writeUsergroup", ({ path, payload, headers }) =>
          answer("writeUsergroup", path, (member) =>
            journaled(
              member,
              path,
              headers,
              "usergroup",
              payload,
              UsergroupWriteResult,
              usergroups.write(member, path.workspaceId, payload)
            )
          )
        )
        .handle("setPhoto", ({ path, payload, headers }) =>
          answer("setPhoto", path, (member) =>
            journaled(
              member,
              path,
              headers,
              "profilePhoto",
              Schema.encodeSync(ProfilePhotoRequest)(payload),
              MemberProfile,
              me.setPhoto(member, path.workspaceId, payload)
            )
          )
        )
        .handle("operationReceipt", ({ path }) =>
          viewerIn(path.workspaceId).pipe(
            Effect.flatMap((viewer) =>
              found(operations.receipt(viewer, path.operationId))
            ),
            Effect.withSpan("ChatPeopleApi.operationReceipt"),
            Effect.annotateLogs(path)
          )
        )
        .handle("connectInvites", ({ path, urlParams }) =>
          answer("connectInvites", path, (member) =>
            invites.list(member, path.workspaceId, urlParams.cursor)
          )
        )
        .handle("connectWrite", ({ path, payload, headers }) =>
          answer("connectWrite", path, (member) =>
            journaled(
              member,
              path,
              headers,
              "connect",
              payload,
              ConnectResult,
              invites.write(member, path.workspaceId, payload)
            )
          )
        )
        .handle("setStatus", ({ path, payload }) =>
          answer("setStatus", path, (member) =>
            me.setStatus(member, path.workspaceId, payload)
          )
        )
        .handle("setDnd", ({ path, payload }) =>
          answer("setDnd", path, (member) =>
            me.setDnd(member, path.workspaceId, payload.until)
          )
        )
        .handle("setPresence", ({ path, payload }) =>
          answer("setPresence", path, (member) =>
            me.setPresence(member, path.workspaceId, payload.state)
          )
        )
        .handle("setProfile", ({ path, payload }) =>
          answer("setProfile", path, (member) =>
            me.setProfile(member, path.workspaceId, payload)
          )
        );
    })
);
