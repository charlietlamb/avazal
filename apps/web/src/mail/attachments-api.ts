import {
  AttachmentUpload,
  type AttachmentUploadRequest,
} from "@avazal/schema/attachment";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/api";

const ATTACHMENTS_PATH = "/v1/mail/attachments";

const decodeUpload = Schema.decodeUnknownSync(AttachmentUpload);

export type AttachmentUploadInput = typeof AttachmentUploadRequest.Encoded;

class BucketUploadError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`attachment upload ${status}`);
    this.status = status;
  }
}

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
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", upload.url);
    for (const [name, value] of Object.entries(upload.headers)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total);
      }
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new BucketUploadError(xhr.status));
    xhr.onerror = () => reject(new BucketUploadError(0));
    xhr.onabort = () => reject(new DOMException("aborted", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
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

const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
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
  const response = await request(
    `/v1/mail/messages/${encodeURIComponent(messageId)}/attachments/${index}`
  );
  saveBlob(await response.blob(), filename);
};
