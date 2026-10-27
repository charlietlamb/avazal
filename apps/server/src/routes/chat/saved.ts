import { ChatActivityDone } from "@avazal/chat/chat-activity-done";
import { ChatDrafts } from "@avazal/chat/chat-drafts";
import { ChatLater } from "@avazal/chat/chat-later";
import { ChatPreferencesStore } from "@avazal/chat/chat-preferences";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import type {
  ActivityDoneKey,
  ChatPreferencesPatch,
  DraftKey,
  LaterKey,
  LaterState,
  SaveDraftRequest,
  SaveLaterRequest,
} from "@avazal/schema/chat-saved";
import { CurrentMember } from "@avazal/schema/principal";
import { Effect } from "effect";
import { found } from "./found";

interface WorkspaceQuery {
  readonly urlParams: { readonly workspaceId: ChatWorkspaceId };
}

interface DraftParams {
  readonly urlParams: {
    readonly conversationId: DraftKey["conversationId"];
    readonly threadRootId?: ExternalId | undefined;
  };
}

interface LaterQuery {
  readonly urlParams: {
    readonly state: LaterState;
    readonly workspaceId: ChatWorkspaceId;
  };
}

export const chatDrafts = ({ urlParams }: WorkspaceQuery) =>
  Effect.gen(function* () {
    const drafts = yield* ChatDrafts;
    return yield* found(
      drafts.list(yield* CurrentMember, urlParams.workspaceId)
    );
  }).pipe(
    Effect.withSpan("ChatSavedApi.drafts"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );

export const chatSaveDraft = ({ payload }: { payload: SaveDraftRequest }) =>
  Effect.gen(function* () {
    const drafts = yield* ChatDrafts;
    return yield* found(drafts.save(yield* CurrentMember, payload));
  }).pipe(
    Effect.withSpan("ChatSavedApi.saveDraft"),
    Effect.annotateLogs({ conversationId: payload.conversationId })
  );

export const chatDeleteDraft = ({ urlParams }: DraftParams) =>
  Effect.gen(function* () {
    const drafts = yield* ChatDrafts;
    yield* found(
      drafts.remove(yield* CurrentMember, {
        conversationId: urlParams.conversationId,
        threadRootId: urlParams.threadRootId ?? null,
      })
    );
  }).pipe(
    Effect.withSpan("ChatSavedApi.deleteDraft"),
    Effect.annotateLogs({ conversationId: urlParams.conversationId })
  );

export const chatLater = ({ urlParams }: LaterQuery) =>
  Effect.gen(function* () {
    const later = yield* ChatLater;
    return yield* found(
      later.list(yield* CurrentMember, urlParams.workspaceId, urlParams.state)
    );
  }).pipe(
    Effect.withSpan("ChatSavedApi.later"),
    Effect.annotateLogs({
      workspaceId: urlParams.workspaceId,
      state: urlParams.state,
    })
  );

export const chatSaveLater = ({ payload }: { payload: SaveLaterRequest }) =>
  Effect.gen(function* () {
    const later = yield* ChatLater;
    return yield* found(later.save(yield* CurrentMember, payload));
  }).pipe(
    Effect.withSpan("ChatSavedApi.saveLater"),
    Effect.annotateLogs({
      conversationId: payload.conversationId,
      messageId: payload.messageId,
    })
  );

export const chatDeleteLater = ({ urlParams }: { urlParams: LaterKey }) =>
  Effect.gen(function* () {
    const later = yield* ChatLater;
    yield* found(later.remove(yield* CurrentMember, urlParams));
  }).pipe(
    Effect.withSpan("ChatSavedApi.deleteLater"),
    Effect.annotateLogs({
      conversationId: urlParams.conversationId,
      messageId: urlParams.messageId,
    })
  );

export const chatActivityDone = ({ urlParams }: WorkspaceQuery) =>
  Effect.gen(function* () {
    const done = yield* ChatActivityDone;
    return yield* found(done.list(yield* CurrentMember, urlParams.workspaceId));
  }).pipe(
    Effect.withSpan("ChatSavedApi.activityDone"),
    Effect.annotateLogs({ workspaceId: urlParams.workspaceId })
  );

export const chatMarkActivityDone = ({
  payload,
}: {
  payload: ActivityDoneKey;
}) =>
  Effect.gen(function* () {
    const done = yield* ChatActivityDone;
    return yield* found(done.markDone(yield* CurrentMember, payload));
  }).pipe(
    Effect.withSpan("ChatSavedApi.markActivityDone"),
    Effect.annotateLogs({
      conversationId: payload.conversationId,
      messageId: payload.messageId,
    })
  );

export const chatUndoActivityDone = ({
  urlParams,
}: {
  urlParams: ActivityDoneKey;
}) =>
  Effect.gen(function* () {
    const done = yield* ChatActivityDone;
    yield* found(done.undo(yield* CurrentMember, urlParams));
  }).pipe(
    Effect.withSpan("ChatSavedApi.undoActivityDone"),
    Effect.annotateLogs({
      conversationId: urlParams.conversationId,
      messageId: urlParams.messageId,
    })
  );

export const chatPreferences = () =>
  Effect.gen(function* () {
    const preferences = yield* ChatPreferencesStore;
    return yield* preferences.get(yield* CurrentMember);
  }).pipe(Effect.withSpan("ChatSavedApi.preferences"));

export const chatSetPreferences = ({
  payload,
}: {
  payload: ChatPreferencesPatch;
}) =>
  Effect.gen(function* () {
    const preferences = yield* ChatPreferencesStore;
    return yield* preferences.set(yield* CurrentMember, payload);
  }).pipe(Effect.withSpan("ChatSavedApi.setPreferences"));
