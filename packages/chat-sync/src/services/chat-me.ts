import type { ChatChange } from "@avazal/chat/domain/changes";
import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatDirectory } from "@avazal/chat/repositories/members/chat-directory";
import type {
  ManualPresence,
  ProfileRequest,
} from "@avazal/schema/chat/api/people";
import type { MemberProfile } from "@avazal/schema/chat/api/read";
import type { MemberStatus } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ProfilePhotoRequest } from "@avazal/schema/chat/profile-photo";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { deliveredButStale } from "../domain/write-rejection";
import {
  requireOperation,
  WriteContext,
  type WriteError,
  WriteNotFound,
  type Writer,
} from "./writes/write-context";

type Write<A> = Effect.Effect<A, WriteError>;

export interface ChatMeShape {
  readonly setDnd: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    until: Date | null
  ) => Write<MemberProfile>;
  readonly setPhoto: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    request: ProfilePhotoRequest
  ) => Write<MemberProfile>;
  readonly setPresence: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    state: ManualPresence
  ) => Write<MemberProfile>;
  readonly setProfile: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    patch: ProfileRequest
  ) => Write<MemberProfile>;
  readonly setStatus: (
    session: Session,
    workspaceId: ChatWorkspaceId,
    status: MemberStatus
  ) => Write<MemberProfile>;
}

export class ChatMe extends Context.Tag("@avazal/chat-sync/ChatMe")<
  ChatMe,
  ChatMeShape
>() {}

type Refresh = (
  session: ChatSession,
  writer: Writer
) => Effect.Effect<readonly ChatChange[], ChatWriteError>;

const memberRefresh: Refresh = (session, writer) =>
  Effect.map(
    session.memberInfo(writer.viewer.memberId),
    (page) => page.changes
  );

const presenceRefresh =
  (dndUntil?: Date | null): Refresh =>
  (session, writer) =>
    Effect.map(session.presence([writer.viewer.memberId]), (page) =>
      page.changes.map((change) =>
        change._tag === "PresenceSeen" && dndUntil !== undefined
          ? { ...change, dndUntil }
          : change
      )
    );

export const ChatMeLive = Layer.effect(
  ChatMe,
  Effect.gen(function* () {
    const context = yield* WriteContext;
    const directory = yield* ChatDirectory;
    const store = yield* ChatStore;

    const refreshedProfile = (writer: Writer, changes: readonly ChatChange[]) =>
      Effect.gen(function* () {
        if (changes.length > 0) {
          yield* store.apply(writer.workspaceId, changes);
        }
        return yield* directory
          .profile(writer.viewer, writer.viewer.memberId)
          .pipe(
            Effect.flatMap(
              Option.match({
                onNone: () => Effect.fail(new WriteNotFound()),
                onSome: Effect.succeed,
              })
            )
          );
      });

    const writeThen = (
      session: Session,
      workspaceId: ChatWorkspaceId,
      write: (session: ChatSession) => Effect.Effect<void, ChatWriteError>,
      refresh: Refresh
    ) =>
      Effect.gen(function* () {
        const writer = yield* context.inWorkspace(session, workspaceId);
        const changes = yield* writer.run((chat) =>
          Effect.zipRight(write(chat), refresh(chat, writer))
        );
        return yield* refreshedProfile(writer, changes);
      });

    return ChatMe.of({
      setPhoto: (session, workspaceId, request) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          yield* requireOperation(writer, "profilePhoto");
          yield* writer.run((chat) =>
            chat.setPhoto === undefined
              ? Effect.fail(
                  new Rejected({
                    reason: "Profile photos are not supported here",
                  })
                )
              : chat.setPhoto(request)
          );
          return yield* writer
            .run((chat) => memberRefresh(chat, writer))
            .pipe(
              Effect.flatMap((changes) => refreshedProfile(writer, changes)),
              deliveredButStale(
                "Your profile photo was saved. Refresh your profile to see it."
              )
            );
        }).pipe(Effect.withSpan("ChatMe.setPhoto")),
      setStatus: (session, workspaceId, status) =>
        writeThen(
          session,
          workspaceId,
          (chat) => chat.setStatus(status),
          memberRefresh
        ).pipe(Effect.withSpan("ChatMe.setStatus")),
      setProfile: (session, workspaceId, patch) =>
        writeThen(
          session,
          workspaceId,
          (chat) => chat.setProfile(patch),
          memberRefresh
        ).pipe(Effect.withSpan("ChatMe.setProfile")),
      setDnd: (session, workspaceId, until) =>
        Effect.gen(function* () {
          const writer = yield* context.inWorkspace(session, workspaceId);
          yield* writer.run((chat) => chat.setDnd(until));
          return yield* writer
            .run(
              (chat) =>
                chat.ownDnd?.(writer.viewer.memberId) ??
                presenceRefresh(until)(chat, writer)
            )
            .pipe(
              Effect.flatMap((changes) => refreshedProfile(writer, changes)),
              deliveredButStale(
                "Your notification pause was updated, but Avazal couldn’t read it back yet."
              )
            );
        }).pipe(Effect.withSpan("ChatMe.setDnd")),
      setPresence: (session, workspaceId, state) =>
        writeThen(
          session,
          workspaceId,
          (chat) => chat.setPresence(state),
          presenceRefresh()
        ).pipe(Effect.withSpan("ChatMe.setPresence")),
    });
  })
);
