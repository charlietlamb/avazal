import { refreshHomesAfterWrite } from "@avazal/ambient/services/assistant/home-refresh";
import { ChatActivityDone } from "@avazal/chat/repositories/activity/chat-activity-done";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatDrafts } from "@avazal/chat/repositories/messages/chat-drafts";
import { ChatLater } from "@avazal/chat/repositories/messages/chat-later";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember, UserId } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { found } from "../../../http/api-errors";

const messageLogs = (key: {
  readonly conversationId: string;
  readonly messageId: string;
}) => ({ conversationId: key.conversationId, messageId: key.messageId });

export const ChatSavedApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSaved",
  (handlers) =>
    Effect.gen(function* () {
      const drafts = yield* ChatDrafts;
      const later = yield* ChatLater;
      const done = yield* ChatActivityDone;
      const preferences = yield* ChatPreferencesStore;

      return handlers
        .handle("drafts", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(drafts.list(member, urlParams.workspaceId))
          ).pipe(
            Effect.withSpan("ChatSavedApi.drafts"),
            Effect.annotateLogs(urlParams)
          )
        )
        .handle("saveDraft", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(drafts.save(member, payload))
          ).pipe(
            Effect.withSpan("ChatSavedApi.saveDraft"),
            Effect.annotateLogs({ conversationId: payload.conversationId })
          )
        )
        .handle("deleteDraft", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(
              drafts.remove(member, {
                conversationId: urlParams.conversationId,
                threadRootId: urlParams.threadRootId ?? null,
              })
            )
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("ChatSavedApi.deleteDraft"),
            Effect.annotateLogs({ conversationId: urlParams.conversationId })
          )
        )
        .handle("later", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(later.list(member, urlParams.workspaceId, urlParams.state))
          ).pipe(
            Effect.withSpan("ChatSavedApi.later"),
            Effect.annotateLogs(urlParams)
          )
        )
        .handle("saveLater", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(later.save(member, payload))
          ).pipe(
            Effect.withSpan("ChatSavedApi.saveLater"),
            Effect.annotateLogs(messageLogs(payload))
          )
        )
        .handle("deleteLater", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(later.remove(member, urlParams))
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("ChatSavedApi.deleteLater"),
            Effect.annotateLogs(messageLogs(urlParams))
          )
        )
        .handle("activityDone", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(done.list(member, urlParams.workspaceId))
          ).pipe(
            Effect.withSpan("ChatSavedApi.activityDone"),
            Effect.annotateLogs(urlParams)
          )
        )
        .handle("markActivityDone", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(done.markDone(member, payload))
          ).pipe(
            Effect.withSpan("ChatSavedApi.markActivityDone"),
            Effect.annotateLogs(messageLogs(payload))
          )
        )
        .handle("undoActivityDone", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            found(done.undo(member, urlParams))
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("ChatSavedApi.undoActivityDone"),
            Effect.annotateLogs(messageLogs(urlParams))
          )
        )
        .handle("preferences", () =>
          Effect.flatMap(CurrentMember, preferences.get).pipe(
            Effect.withSpan("ChatSavedApi.preferences")
          )
        )
        .handle("setPreferences", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            preferences
              .set(member, payload)
              .pipe(
                Effect.tap(() =>
                  refreshHomesAfterWrite([UserId.make(member.userId)])
                )
              )
          ).pipe(Effect.withSpan("ChatSavedApi.setPreferences"))
        );
    })
);
