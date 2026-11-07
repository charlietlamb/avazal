import {
  SmartLabel,
  type SmartLabelId,
  type SmartLabelInput,
} from "@avazal/schema/mail/ai";
import {
  LabelLimitReached,
  LabelNameTaken,
} from "@avazal/schema/mail/api/labels";
import { Schema } from "effect";
import { apiErrorBody, jsonBody, request } from "@/lib/network/api";

const LABELS_PATH = "/v1/mail/labels";

const decodeLabels = Schema.decodeUnknownSync(Schema.Array(SmartLabel));
const decodeLabel = Schema.decodeUnknownSync(SmartLabel);

const labelPath = (labelId: SmartLabelId) =>
  `${LABELS_PATH}/${encodeURIComponent(labelId)}`;

export const fetchLabels = async (signal?: AbortSignal) => {
  const response = await request(LABELS_PATH, { signal });
  return decodeLabels(await response.json());
};

const conflictOf = apiErrorBody(
  Schema.Union(LabelLimitReached, LabelNameTaken)
);

const labelConflict = (error: unknown) => conflictOf(error) ?? error;

const saveLabel = async (path: string, init: RequestInit) => {
  const response = await request(path, init).catch((error: unknown) => {
    throw labelConflict(error);
  });
  return decodeLabel(await response.json());
};

export const createLabel = (input: SmartLabelInput) =>
  saveLabel(LABELS_PATH, jsonBody("POST", input));

export const updateLabel = (labelId: SmartLabelId, input: SmartLabelInput) =>
  saveLabel(labelPath(labelId), jsonBody("PUT", input));

export const deleteLabel = async (labelId: SmartLabelId) => {
  await request(labelPath(labelId), { method: "DELETE" });
};

export const putThreadLabel = async (
  threadId: string,
  labelId: SmartLabelId,
  apply: boolean | null
) => {
  await request(
    `/v1/mail/threads/${encodeURIComponent(threadId)}/labels/${encodeURIComponent(labelId)}`,
    jsonBody("PUT", { apply })
  );
};
