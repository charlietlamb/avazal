import type { HistoryList } from "../transport/wire";

type HistoryRecord = (typeof HistoryList.Type)["history"][number];

export interface ChangeSet {
  readonly deleted: Set<string>;
  readonly upserted: Set<string>;
}

export const emptyChangeSet = (): ChangeSet => ({
  upserted: new Set(),
  deleted: new Set(),
});

export const foldHistory = (
  changes: ChangeSet,
  records: readonly HistoryRecord[]
) => {
  for (const record of records) {
    const touched = [
      ...(record.messagesAdded ?? []),
      ...(record.labelsAdded ?? []),
      ...(record.labelsRemoved ?? []),
    ];
    for (const { message } of touched) {
      changes.deleted.delete(message.id);
      changes.upserted.add(message.id);
    }
    for (const { message } of record.messagesDeleted ?? []) {
      changes.upserted.delete(message.id);
      changes.deleted.add(message.id);
    }
  }
  return changes;
};
