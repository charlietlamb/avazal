import {
  AttachmentUpload,
  type AttachmentUploadRequest,
} from "@avazal/schema/attachment";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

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

export const presignAttachment = async (input: AttachmentUploadInput) => {
  const response = await request(ATTACHMENTS_PATH, jsonBody("POST", input));
  return decodeUpload(await response.json());
};

export const putToBucket = (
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

export const removeAttachment = async (key: string) => {
  const id = key.slice(key.lastIndexOf("/") + 1);
  await request(`${ATTACHMENTS_PATH}/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
};
