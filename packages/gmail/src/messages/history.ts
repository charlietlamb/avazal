import type { LabelChange } from "@avazal/mail/ports/mail-provider";
import type { HistoryList } from "../transport/wire";

type HistoryRecord = (typeof HistoryList.Type)["history"][number];

interface Delta {
  readonly added: Set<string>;
  readonly removed: Set<string>;
}

export const foldHistory = (records: readonly HistoryRecord[]) => {
  const upserted = new Set<string>();
  const deleted = new Set<string>();
  const relabeled = new Map<string, Delta>();
  const shift = (id: string, labels: readonly string[], into: keyof Delta) => {
    if (upserted.has(id) || deleted.has(id)) {
      return;
    }
    const delta = relabeled.get(id) ?? { added: new Set(), removed: new Set() };
    const from = into === "added" ? delta.removed : delta.added;
    for (const label of labels) {
      from.delete(label);
      delta[into].add(label);
    }
    relabeled.set(id, delta);
  };
  for (const record of records) {
    for (const { message } of record.messagesAdded ?? []) {
      relabeled.delete(message.id);
      deleted.delete(message.id);
      upserted.add(message.id);
    }
    for (const { message, labelIds } of record.labelsAdded ?? []) {
      shift(message.id, labelIds, "added");
    }
    for (const { message, labelIds } of record.labelsRemoved ?? []) {
      shift(message.id, labelIds, "removed");
    }
    for (const { message } of record.messagesDeleted ?? []) {
      relabeled.delete(message.id);
      upserted.delete(message.id);
      deleted.add(message.id);
    }
  }
  return {
    upserted: [...upserted],
    deleted: [...deleted],
    relabeled: [...relabeled].map(
      ([providerMessageId, { added, removed }]): LabelChange => ({
        providerMessageId,
        added: [...added],
        removed: [...removed],
      })
    ),
  };
};
