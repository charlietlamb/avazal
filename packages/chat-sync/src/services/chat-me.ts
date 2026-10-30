import type { ChatChange } from "@avazal/chat/changes";
import { ChatDirectory } from "@avazal/chat/chat-directory";
import type { ChatSession } from "@avazal/chat/chat-provider";
import { ChatStore } from "@avazal/chat/chat-store";
import { type ChatWriteError, Rejected } from "@avazal/chat/errors";
import type { MemberStatus } from "@avazal/schema/chat";
import type {
  ManualPresence,
  MemberProfile,
  ProfileRequest,
} from "@avazal/schema/chat-api";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { ProfilePhotoRequest } from "@avazal/schema/chat-profile-photo";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import {
  requireOperation,
  WriteContext,
  type WriteError,
  WriteNotFound,
  type Writer,
} from "./write-context";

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
              Effect.catchAllCause(() =>
                Effect.fail(
                  new Rejected({
                    reason:
                      "Your profile photo was saved. Refresh your profile to see it.",
                    outcome: "delivered",
                  })
                )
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
        writeThen(
          session,
          workspaceId,
          (chat) => chat.setDnd(until),
          presenceRefresh(until)
        ).pipe(Effect.withSpan("ChatMe.setDnd")),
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
