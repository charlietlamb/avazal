import type { ThreadRow } from "@avazal/schema/mail/ai";
import { isInFolder, type MailView } from "@/mail/state/mail-view";

export type RowChip =
  | "ready"
  | "redraft"
  | { readonly kind: "gaps"; readonly count: number };

const DRAFT_CHIPS: Readonly<Record<string, RowChip | undefined>> = {
  Ready: "ready",
  Stale: "redraft",
};

export const rowChip = (thread: ThreadRow, view: MailView): RowChip | null => {
  if (isInFolder(view, "sent")) {
    return null;
  }
  const count = thread.draft?.gaps ?? 0;
  if (isInFolder(view, "drafts") && count > 0) {
    return { kind: "gaps", count };
  }
  return DRAFT_CHIPS[thread.draft?.status ?? ""] ?? null;
};
