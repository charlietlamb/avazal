import type { ThreadRow } from "@avazal/schema/mail/ai";
import { plural } from "@avazal/ui/lib/text/plural";
import { isInFolder, type MailView } from "@/mail/state/mail-view";

type ChipTone = "ai" | "attention" | "neutral";

export interface RowChip {
  readonly label: string;
  readonly tone: ChipTone;
}

const draftsViewChip = (thread: ThreadRow): RowChip | null => {
  const draft = thread.draft;
  if (draft === undefined) {
    return null;
  }
  if (draft.status === "Stale") {
    return { label: "Out of date", tone: "neutral" };
  }
  return draft.gaps > 0
    ? { label: plural(draft.gaps, "gap"), tone: "attention" }
    : { label: "Ready", tone: "ai" };
};

const listChip = (thread: ThreadRow): RowChip | null => {
  const draft = thread.draft;
  if (draft?.status === "Ready" && draft.gaps > 0) {
    return { label: plural(draft.gaps, "gap"), tone: "neutral" };
  }
  if (draft?.status === "Ready") {
    return { label: "Draft ready", tone: "ai" };
  }
  return draft?.status === "Stale"
    ? { label: "Out of date", tone: "neutral" }
    : null;
};

export const rowChip = (thread: ThreadRow, view: MailView): RowChip | null =>
  isInFolder(view, "drafts") ? draftsViewChip(thread) : listChip(thread);
