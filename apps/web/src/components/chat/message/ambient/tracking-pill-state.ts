import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { TrackingView } from "@avazal/schema/assistant/tracking";
import { firstName } from "@/mail/compose/recipients/addresses";

export type TrackingChipKind =
  | "claimed"
  | "shipped"
  | "told"
  | "done"
  | "waiting";

export type TrackingPill =
  | { readonly kind: "working"; readonly runId: AgentRunId }
  | {
      readonly kind: TrackingChipKind;
      readonly label: string;
      readonly href: string | null;
    };

const SETTLED = {
  shipped: { pull: "merged", issue: "done", none: "Shipped" },
  told: { pull: "told", issue: "told", none: "Told" },
} as const;

const settled = (
  row: TrackingView,
  kind: keyof typeof SETTLED
): TrackingPill => {
  const words = SETTLED[kind];
  if (row.pullRequest !== undefined) {
    return {
      kind,
      label: `PR #${row.pullRequest.number} · ${words.pull}`,
      href: row.pullRequest.url,
    };
  }
  if (row.issue !== undefined) {
    return {
      kind,
      label: `${row.issue.identifier} · ${words.issue}`,
      href: null,
    };
  }
  return { kind, label: words.none, href: null };
};

const claimed = (row: TrackingView): TrackingPill => {
  if (row.pullRequest !== undefined) {
    return {
      kind: "claimed",
      label: `PR #${row.pullRequest.number}`,
      href: row.pullRequest.url,
    };
  }
  const label =
    row.ownerName === undefined
      ? "Claimed"
      : `Claimed · ${firstName(row.ownerName)}`;
  return { kind: "claimed", label, href: null };
};

export const draftWaiting = (row: TrackingView, ownDraft: boolean) =>
  ownDraft &&
  row.mine === true &&
  row.draft !== undefined &&
  row.draft.sentAt === undefined;

export const trackingPill = (
  row: TrackingView,
  ownDraft: boolean
): TrackingPill | null => {
  if (draftWaiting(row, ownDraft)) {
    return { kind: "waiting", label: "Draft waiting", href: null };
  }
  if (row.working && row.runId !== undefined) {
    return { kind: "working", runId: row.runId };
  }
  switch (row.stage) {
    case "open":
      return null;
    case "claimed":
      return claimed(row);
    case "shipped":
    case "told":
      return settled(row, row.stage);
    case "done":
      return { kind: "done", label: "Done", href: null };
    default:
      return null;
  }
};
