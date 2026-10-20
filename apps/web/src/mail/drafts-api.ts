import { AiSettings, type DraftId, ReplyRequest } from "@avazal/schema/mail-ai";
import { SendAccepted } from "@avazal/schema/outbox";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";
import type { DraftEdit } from "@/mail/mail-state";

const SETTINGS_PATH = "/v1/mail/settings/ai";

const decodeSettings = Schema.decodeUnknownSync(AiSettings);
const decodeAccepted = Schema.decodeUnknownSync(SendAccepted);
const encodeReply = Schema.encodeSync(ReplyRequest);

const threadPath = (threadId: string) =>
  `/v1/mail/threads/${encodeURIComponent(threadId)}`;

const draftPath = (draftId: DraftId) =>
  `/v1/mail/drafts/${encodeURIComponent(draftId)}`;

export const requestDraft = async (threadId: string) => {
  await request(`${threadPath(threadId)}/draft`, { method: "POST" });
};

export const saveDraft = async (draftId: DraftId, edit: DraftEdit) => {
  await request(draftPath(draftId), jsonBody("PUT", edit));
};

export const discardDraft = async (draftId: DraftId) => {
  await request(`${draftPath(draftId)}/discard`, { method: "POST" });
};

export const keepDraft = async (draftId: DraftId) => {
  await request(`${draftPath(draftId)}/keep`, { method: "POST" });
};

export const sendReply = async (threadId: string, reply: ReplyRequest) => {
  const response = await request(
    `${threadPath(threadId)}/reply`,
    jsonBody("POST", encodeReply(reply))
  );
  return decodeAccepted(await response.json());
};

export const fetchAiSettings = async () => {
  const response = await request(SETTINGS_PATH);
  return decodeSettings(await response.json());
};

export const putAiSettings = async (settings: AiSettings) => {
  const response = await request(SETTINGS_PATH, jsonBody("PUT", settings));
  return decodeSettings(await response.json());
};
