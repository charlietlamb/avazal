import {
  AttachmentUpload,
  type AttachmentUploadRequest,
} from "@avazal/schema/mail/content/attachment";
import { Data, Schema } from "effect";
import { ApiError, jsonBody, request } from "@/lib/network/api";
import { saveBlob } from "@/lib/storage/save-blob";
import { xhrUpload } from "@/lib/storage/xhr-upload";

const ATTACHMENTS_PATH = "/v1/mail/attachments";

const decodeUpload = Schema.decodeUnknownSync(AttachmentUpload);

export type AttachmentUploadInput = typeof AttachmentUploadRequest.Encoded;

class BucketUploadFailed extends Data.TaggedError("BucketUploadFailed")<{
  readonly status: number;
}> {}

const presignAttachment = async (
  input: AttachmentUploadInput,
  signal: AbortSignal
) => {
  const response = await request(ATTACHMENTS_PATH, {
    ...jsonBody("POST", input),
    signal,
  });
  return decodeUpload(await response.json());
};

const putToBucket = (
  upload: AttachmentUpload,
  file: Blob,
  onProgress: (fraction: number) => void,
  signal: AbortSignal
) =>
  xhrUpload({
    body: file,
    headers: upload.headers,
    method: "PUT",
    onProgress,
    signal,
    url: upload.url,
  }).catch((error: unknown) => {
    throw error instanceof ApiError
      ? new BucketUploadFailed({ status: error.status })
      : error;
  });

export const uploadAttachment = async (
  input: AttachmentUploadInput,
  file: Blob,
  onProgress: (fraction: number) => void,
  signal: AbortSignal
) => {
  const presigned = await presignAttachment(input, signal);
  signal.throwIfAborted();
  await putToBucket(presigned, file, onProgress, signal);
  return presigned.attachment;
};

export const removeAttachment = async (key: string) => {
  const id = key.slice(key.lastIndexOf("/") + 1);
  await request(`${ATTACHMENTS_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
};

export const fetchReceived = async (messageId: string, index: number) => {
  const response = await request(
    `/v1/mail/messages/${encodeURIComponent(messageId)}/attachments/${index}`
  );
  return response.blob();
};

export const downloadReceived = async ({
  filename,
  index,
  messageId,
}: {
  readonly filename: string;
  readonly index: number;
  readonly messageId: string;
}) => {
  saveBlob(await fetchReceived(messageId, index), filename);
};
