import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import {
  ActivityDone,
  type ActivityDoneKey,
  ActivityDonePage,
  ChatDraft,
  ChatPreferences,
  ChatPreferencesPatch,
  type DraftKey,
  DraftsPage,
  LaterItem,
  type LaterKey,
  LaterPage,
  type LaterState,
  SaveDraftRequest,
  SaveLaterRequest,
} from "@avazal/schema/chat/messages/saved";
import { MessageList } from "@avazal/schema/chat/surfaces";
import { Schema } from "effect";
import { workspacePath } from "@/chat/api/chat-http";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const encodeDoneKey = Schema.encodeSync(
  ActivityDone.pipe(Schema.pick("conversationId", "messageId"))
);
const encodeDraft = Schema.encodeSync(SaveDraftRequest);
const encodeLater = Schema.encodeSync(SaveLaterRequest);
const encodePreferences = Schema.encodeSync(ChatPreferencesPatch);

const draftParams = (key: DraftKey) =>
  new URLSearchParams({
    conversationId: key.conversationId,
    ...(key.threadRootId === null ? {} : { threadRootId: key.threadRootId }),
  });

export const fetchDrafts = async (workspaceId: ChatWorkspaceId) =>
  requestJson(
    DraftsPage,
    `/v1/chat/drafts?${new URLSearchParams({ workspaceId })}`
  );

export const saveDraft = async (
  body: SaveDraftRequest,
  init: Pick<RequestInit, "keepalive"> = {}
) =>
  requestJson(ChatDraft, "/v1/chat/drafts", {
    ...jsonBody("PUT", encodeDraft(body)),
    ...init,
  });

export const deleteDraft = async (
  key: DraftKey,
  init: Pick<RequestInit, "keepalive"> = {}
) => {
  await request(`/v1/chat/drafts?${draftParams(key)}`, {
    method: "DELETE",
    ...init,
  });
};

export const fetchLater = async (
  workspaceId: ChatWorkspaceId,
  state: LaterState
) =>
  requestJson(
    LaterPage,
    `/v1/chat/later?${new URLSearchParams({ workspaceId, state })}`
  );

export const saveLater = async (body: SaveLaterRequest) =>
  requestJson(LaterItem, "/v1/chat/later", jsonBody("PUT", encodeLater(body)));

export const deleteLater = async (key: LaterKey) => {
  await request(
    `/v1/chat/later?${new URLSearchParams({ conversationId: key.conversationId, messageId: key.messageId })}`,
    { method: "DELETE" }
  );
};

const DONE_PATH = "/v1/chat/activity/done";

export const fetchActivityDone = async (workspaceId: ChatWorkspaceId) =>
  requestJson(
    ActivityDonePage,
    `${DONE_PATH}?${new URLSearchParams({ workspaceId })}`
  );

export const markActivityDone = async (key: ActivityDoneKey) =>
  requestJson(ActivityDone, DONE_PATH, jsonBody("PUT", encodeDoneKey(key)));

export const undoActivityDone = async (key: ActivityDoneKey) => {
  await request(
    `${DONE_PATH}?${new URLSearchParams({ conversationId: key.conversationId, messageId: key.messageId })}`,
    { method: "DELETE" }
  );
};

export const fetchPreferences = async () =>
  requestJson(ChatPreferences, "/v1/chat/preferences");

export const setPreferences = async (patch: ChatPreferencesPatch) =>
  requestJson(
    ChatPreferences,
    "/v1/chat/preferences",
    jsonBody("PUT", encodePreferences(patch))
  );

export const fetchSent = async (workspaceId: ChatWorkspaceId) =>
  requestJson(MessageList, `${workspacePath(workspaceId)}/sent`);
