import type { ThreadRow } from "@avazal/schema/mail/ai";
import { isInFolder, type MailView } from "@/mail/state/mail-view";

export type RowChip = "ready" | "redraft";

const DRAFT_CHIPS: Readonly<Record<string, RowChip | undefined>> = {
  Ready: "ready",
  Stale: "redraft",
};

export const rowChip = (thread: ThreadRow, view: MailView): RowChip | null =>
  isInFolder(view, "sent")
    ? null
    : (DRAFT_CHIPS[thread.draft?.status ?? ""] ?? null);
