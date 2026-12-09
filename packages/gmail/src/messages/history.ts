import type { LabelChange } from "@avazal/mail/ports/mail-provider";
import type { HistoryList } from "../transport/wire";

type HistoryRecord = (typeof HistoryList.Type)["history"][number];

interface Delta {
  readonly added: Set<string>;
  readonly removed: Set<string>;
}

export const foldHistory = (records: readonly HistoryRecord[]) => {
  const additions = new Map<string, string>();
  const addedToInbox = new Set<string>();
  const deleted = new Set<string>();
  const relabeled = new Map<string, Delta>();
  const shift = (id: string, labels: readonly string[], into: keyof Delta) => {
    if (additions.has(id) || deleted.has(id)) {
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
      if (!additions.has(message.id)) {
        additions.set(message.id, record.id);
      }
    }
    for (const { message, labelIds } of record.labelsAdded ?? []) {
      if (additions.has(message.id) && labelIds.includes("INBOX")) {
        addedToInbox.add(message.id);
      }
      shift(message.id, labelIds, "added");
    }
    for (const { message, labelIds } of record.labelsRemoved ?? []) {
      shift(message.id, labelIds, "removed");
    }
    for (const { message } of record.messagesDeleted ?? []) {
      relabeled.delete(message.id);
      additions.delete(message.id);
      deleted.add(message.id);
    }
  }
  return {
    additions: new Map([...additions].filter(([id]) => !addedToInbox.has(id))),
    upserted: [...additions.keys()],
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
