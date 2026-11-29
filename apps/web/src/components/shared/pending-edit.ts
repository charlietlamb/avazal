import { ExternalId } from "@avazal/schema/chat/ids";
import { TaskCreate, TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import { Option, Schema } from "effect";
import {
  createSharedTask,
  updateSharedTask,
} from "@/components/shared/shared-api";
import { ApiError, apiErrorBody } from "@/lib/network/api";

export const PendingEdit = Schema.Union(
  Schema.TaggedStruct("Update", {
    fileId: ExternalId,
    itemId: ExternalId,
    update: TaskValueUpdate,
  }),
  Schema.TaggedStruct("Create", { fileId: ExternalId, create: TaskCreate })
);
export type PendingEdit = typeof PendingEdit.Type;

const STORAGE_KEY = "avazal:shared-pending-edit";
const StoredEdit = Schema.parseJson(PendingEdit);
const encodeStored = Schema.encodeSync(StoredEdit);
const decodeStored = Schema.decodeUnknownOption(StoredEdit);

export const MAX_SEND_ATTEMPTS = 3;
const BACKOFF_MS = 2000;
const MAX_WAIT_MS = 30_000;
const RETRY_IN = /Try again in (\d+)s/;

export const holdEdit = (storage: Storage, edit: PendingEdit) =>
  storage.setItem(STORAGE_KEY, encodeStored(edit));

export const heldEdit = (
  storage: Storage,
  fileId: ExternalId
): Option.Option<PendingEdit> =>
  decodeStored(storage.getItem(STORAGE_KEY)).pipe(
    Option.filter((edit) => edit.fileId === fileId)
  );

export const dropEdit = (storage: Storage) => storage.removeItem(STORAGE_KEY);

export const sendEdit = (edit: PendingEdit) =>
  edit._tag === "Update"
    ? updateSharedTask(edit.fileId, edit.itemId, edit.update)
    : createSharedTask(edit.fileId, edit.create);

const RetryHint = Schema.Struct({
  reason: Schema.String,
  retryAfterSeconds: Schema.optional(Schema.Number),
});
const retryHintOf = apiErrorBody(RetryHint);

const hintedSeconds = (error: unknown) => {
  const hint = retryHintOf(error);
  if (hint === null) {
    return null;
  }
  if (hint.retryAfterSeconds !== undefined) {
    return hint.retryAfterSeconds;
  }
  const said = RETRY_IN.exec(hint.reason)?.[1];
  return said === undefined ? null : Number(said);
};

const isTransient = (error: unknown) =>
  error instanceof TypeError ||
  (error instanceof ApiError && error.status >= 500);

const retryWaitMs = (error: unknown): number | null => {
  const seconds = hintedSeconds(error);
  if (seconds !== null) {
    return Math.min(seconds * 1000, MAX_WAIT_MS);
  }
  return isTransient(error) ? BACKOFF_MS : null;
};

export type Wait = (ms: number) => Promise<void>;

const delay: Wait = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const sendUntilLanded = (
  edit: PendingEdit,
  wait: Wait,
  attempt = 1
): Promise<unknown> =>
  sendEdit(edit).catch((error: unknown) => {
    const ms = retryWaitMs(error);
    if (ms === null || attempt >= MAX_SEND_ATTEMPTS) {
      throw error;
    }
    return wait(ms).then(() => sendUntilLanded(edit, wait, attempt + 1));
  });

const replaying = new Set<ExternalId>();

export const replayHeldEdit = async (
  storage: Storage,
  fileId: ExternalId,
  wait: Wait = delay
) => {
  const held = heldEdit(storage, fileId);
  if (Option.isNone(held) || replaying.has(fileId)) {
    return false;
  }
  replaying.add(fileId);
  try {
    await sendUntilLanded(held.value, wait);
    dropEdit(storage);
    return true;
  } finally {
    replaying.delete(fileId);
  }
};
