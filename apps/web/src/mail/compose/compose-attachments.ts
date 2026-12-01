import {
  type Attachment,
  encodedSize,
  encodedTotal,
  formatSize,
  MESSAGE_LIMIT_BYTES,
} from "@avazal/schema/mail/content/attachment";
import { replaceById } from "@/lib/replace-by-id";

export type AttachmentInput = typeof Attachment.Encoded;

export const STILL_UPLOADING = "Wait for attachments to finish uploading.";

export interface PickedFile {
  readonly name: string;
  readonly size: number;
  readonly type: string;
}

type UploadState =
  | { readonly _tag: "Uploading"; readonly progress: number }
  | { readonly _tag: "Failed"; readonly message: string };

export interface PendingUpload {
  readonly filename: string;
  readonly id: string;
  readonly size: number;
  readonly state: UploadState;
}

export type UploadAction =
  | { readonly type: "added"; readonly uploads: readonly PendingUpload[] }
  | {
      readonly type: "progressed";
      readonly id: string;
      readonly progress: number;
    }
  | { readonly type: "failed"; readonly id: string; readonly message: string }
  | { readonly type: "settled"; readonly id: string };

type ChipState = UploadState | { readonly _tag: "Ready" };

export interface AttachmentChip {
  readonly filename: string;
  readonly id: string;
  readonly size: number;
  readonly state: ChipState;
}

export interface Admission<F extends PickedFile> {
  readonly file: F;
  readonly problem: string | null;
}

const LIMIT = formatSize(MESSAGE_LIMIT_BYTES);
const CONTENT_TYPE = /^[\w.+-]+\/[\w.+-]+$/;
const FALLBACK_TYPE = "application/octet-stream";

export const uploadedLabel = (size: number, progress: number) => {
  const total = formatSize(size);
  const sent = formatSize(Math.round(size * progress));
  const [amount = sent, unit = ""] = sent.split(" ");
  return `${total.endsWith(unit) ? amount : sent} of ${total}`;
};

const update = (
  uploads: readonly PendingUpload[],
  id: string,
  state: UploadState
) => replaceById(uploads, id, (upload) => ({ ...upload, state }));

export const reduceUploads = (
  uploads: readonly PendingUpload[],
  action: UploadAction
): readonly PendingUpload[] => {
  switch (action.type) {
    case "added":
      return [...uploads, ...action.uploads];
    case "progressed":
      return update(uploads, action.id, {
        _tag: "Uploading",
        progress: action.progress,
      });
    case "failed":
      return update(uploads, action.id, {
        _tag: "Failed",
        message: action.message,
      });
    case "settled":
      return uploads.filter((upload) => upload.id !== action.id);
    default:
      return uploads;
  }
};

const problemFor = (size: number, committed: number) => {
  if (encodedSize(size) > MESSAGE_LIMIT_BYTES) {
    return `${formatSize(size)} is over the ${LIMIT} limit`;
  }
  return committed + encodedSize(size) > MESSAGE_LIMIT_BYTES
    ? `${formatSize(size)} would take this email over ${LIMIT}`
    : null;
};

export const admitFiles = <F extends PickedFile>(
  files: readonly F[],
  committedSizes: readonly number[]
): readonly Admission<F>[] => {
  let committed = encodedTotal(committedSizes);
  return files.map((file) => {
    const problem = problemFor(file.size, committed);
    if (problem === null) {
      committed += encodedSize(file.size);
    }
    return { file, problem };
  });
};

export const contentTypeOf = (file: PickedFile) =>
  CONTENT_TYPE.test(file.type) ? file.type : FALLBACK_TYPE;

export const uploadingSizes = (uploads: readonly PendingUpload[]) =>
  uploads.flatMap((upload) =>
    upload.state._tag === "Uploading" ? [upload.size] : []
  );

export const attachmentChips = (
  ready: readonly AttachmentInput[],
  uploads: readonly PendingUpload[]
): readonly AttachmentChip[] => [
  ...ready.map((attachment) => ({
    id: attachment.key,
    filename: attachment.filename,
    size: attachment.size,
    state: { _tag: "Ready" } as const,
  })),
  ...uploads,
];

export const isUploading = (uploads: readonly PendingUpload[]) =>
  uploads.some((upload) => upload.state._tag === "Uploading");
