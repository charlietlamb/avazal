import { ExternalId } from "@avazal/schema/chat/ids";
import { sharedTarget } from "@avazal/schema/shared/api";
import { TaskCreate, TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import { Option, Schema } from "effect";
import {
  createSharedTask,
  updateSharedTask,
} from "@/components/shared/shared-api";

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

export const holdEdit = (storage: Storage, edit: PendingEdit) =>
  storage.setItem(STORAGE_KEY, encodeStored(edit));

export const takeEdit = (
  storage: Storage,
  fileId: ExternalId
): Option.Option<PendingEdit> => {
  const held = decodeStored(storage.getItem(STORAGE_KEY)).pipe(
    Option.filter((edit) => edit.fileId === fileId)
  );
  if (Option.isSome(held)) {
    storage.removeItem(STORAGE_KEY);
  }
  return held;
};

export const sendEdit = (edit: PendingEdit) =>
  edit._tag === "Update"
    ? updateSharedTask(edit.fileId, edit.itemId, edit.update)
    : createSharedTask(edit.fileId, edit.create);

const settled = () => undefined;

export const retryHeldEdit = (storage: Storage, id: string) =>
  Option.match(
    Option.flatMap(sharedTarget(id), ({ fileId }) => takeEdit(storage, fileId)),
    {
      onNone: () => Promise.resolve(),
      onSome: (edit) => sendEdit(edit).then(settled, settled),
    }
  );
