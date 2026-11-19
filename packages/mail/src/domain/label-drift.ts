import type { LabelChange } from "../ports/mail-provider";

export const RECONCILED_LABELS = ["UNREAD", "INBOX"] as const;
export type ReconciledLabel = (typeof RECONCILED_LABELS)[number];

export interface LabelSnapshot {
  readonly inGmail: ReadonlySet<string>;
  readonly label: ReconciledLabel;
  readonly stored: ReadonlySet<string>;
  readonly storedWithout: ReadonlySet<string>;
}

export const unstoredInAll = (
  snapshots: readonly LabelSnapshot[]
): readonly string[] => {
  const [first, ...rest] = snapshots;
  const stored = (id: string) =>
    snapshots.some(
      (snapshot) => snapshot.stored.has(id) || snapshot.storedWithout.has(id)
    );
  return [...(first?.inGmail ?? [])].filter(
    (id) => rest.every((snapshot) => snapshot.inGmail.has(id)) && !stored(id)
  );
};

export const labelDrift = (
  snapshots: readonly LabelSnapshot[],
  skip: ReadonlySet<string>
): readonly LabelChange[] => {
  const drift = new Map<string, { added: string[]; removed: string[] }>();
  const shift = (id: string, label: string, into: "added" | "removed") => {
    if (skip.has(id)) {
      return;
    }
    const change = drift.get(id) ?? { added: [], removed: [] };
    change[into].push(label);
    drift.set(id, change);
  };
  for (const { label, inGmail, stored, storedWithout } of snapshots) {
    for (const id of stored) {
      if (!inGmail.has(id)) {
        shift(id, label, "removed");
      }
    }
    for (const id of storedWithout) {
      shift(id, label, "added");
    }
  }
  return [...drift].map(([providerMessageId, change]) => ({
    providerMessageId,
    ...change,
  }));
};
