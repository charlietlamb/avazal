import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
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
} from "@avazal/schema/chat-saved";
import { MessageList } from "@avazal/schema/chat-surfaces";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const decodeDrafts = Schema.decodeUnknownSync(DraftsPage);
const decodeDraft = Schema.decodeUnknownSync(ChatDraft);
const decodeDonePage = Schema.decodeUnknownSync(ActivityDonePage);
const decodeDone = Schema.decodeUnknownSync(ActivityDone);
const encodeDoneKey = Schema.encodeSync(
  ActivityDone.pipe(Schema.pick("conversationId", "messageId"))
);
const decodeLaterPage = Schema.decodeUnknownSync(LaterPage);
const decodeLaterItem = Schema.decodeUnknownSync(LaterItem);
const decodePreferences = Schema.decodeUnknownSync(ChatPreferences);
const decodeSent = Schema.decodeUnknownSync(MessageList);
const encodeDraft = Schema.encodeSync(SaveDraftRequest);
const encodeLater = Schema.encodeSync(SaveLaterRequest);
const encodePreferences = Schema.encodeSync(ChatPreferencesPatch);

const json = async (path: string, init?: RequestInit) =>
  (await request(path, init)).json();

const draftParams = (key: DraftKey) =>
  new URLSearchParams({
    conversationId: key.conversationId,
    ...(key.threadRootId === null ? {} : { threadRootId: key.threadRootId }),
  });

export const fetchDrafts = async (workspaceId: ChatWorkspaceId) =>
  decodeDrafts(
    await json(`/v1/chat/drafts?${new URLSearchParams({ workspaceId })}`)
  );

export const saveDraft = async (
  body: SaveDraftRequest,
  init: Pick<RequestInit, "keepalive"> = {}
) =>
  decodeDraft(
    await json("/v1/chat/drafts", {
      ...jsonBody("PUT", encodeDraft(body)),
      ...init,
    })
  );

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
  decodeLaterPage(
    await json(`/v1/chat/later?${new URLSearchParams({ workspaceId, state })}`)
  );

export const saveLater = async (body: SaveLaterRequest) =>
  decodeLaterItem(
    await json("/v1/chat/later", jsonBody("PUT", encodeLater(body)))
  );

export const deleteLater = async (key: LaterKey) => {
  await request(
    `/v1/chat/later?${new URLSearchParams({ conversationId: key.conversationId, messageId: key.messageId })}`,
    { method: "DELETE" }
  );
};

const DONE_PATH = "/v1/chat/activity/done";

export const fetchActivityDone = async (workspaceId: ChatWorkspaceId) =>
  decodeDonePage(
    await json(`${DONE_PATH}?${new URLSearchParams({ workspaceId })}`)
  );

export const markActivityDone = async (key: ActivityDoneKey) =>
  decodeDone(await json(DONE_PATH, jsonBody("PUT", encodeDoneKey(key))));

export const undoActivityDone = async (key: ActivityDoneKey) => {
  await request(
    `${DONE_PATH}?${new URLSearchParams({ conversationId: key.conversationId, messageId: key.messageId })}`,
    { method: "DELETE" }
  );
};

export const fetchPreferences = async () =>
  decodePreferences(await json("/v1/chat/preferences"));

export const setPreferences = async (patch: ChatPreferencesPatch) =>
  decodePreferences(
    await json(
      "/v1/chat/preferences",
      jsonBody("PUT", encodePreferences(patch))
    )
  );

export const fetchSent = async (workspaceId: ChatWorkspaceId) =>
  decodeSent(await json(`/v1/chat/workspaces/${workspaceId}/sent`));
