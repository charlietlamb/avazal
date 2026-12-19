import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import {
  CheckCircleIcon,
  CircleDashedIcon,
  ClockIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { STATE_LABELS } from "@/tasks/agents/agent-keys";
import { prLabel } from "@/tasks/agents/agent-text";

const ICON = "size-3.5 shrink-0";

const ATTENTION_DOT = (
  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-attention" />
);

const GLYPHS: Readonly<Record<AgentClaim["state"], ReactNode>> = {
  pending: <CircleDashedIcon aria-hidden className={ICON} />,
  working: <RingSpinner size={14} strokeWidth={1.8} />,
  needs_you: ATTENTION_DOT,
  pr_open: <GitPullRequestIcon aria-hidden className={ICON} />,
  merged: <GitMergeIcon aria-hidden className={ICON} />,
  done: <CheckCircleIcon aria-hidden className={ICON} />,
  failed: <XCircleIcon aria-hidden className={ICON} />,
  stale: <ClockIcon aria-hidden className={ICON} />,
};

const DELIVERY_LABELS = {
  queued: "Queued",
  unconfirmed: "Delivery unconfirmed",
  delivered: "Informed",
} satisfies Record<NonNullable<AgentClaim["informDelivery"]>, string>;

const labelOf = (claim: AgentClaim) => {
  if (claim.state === "pending") {
    if (claim.informDelivery !== undefined) {
      return DELIVERY_LABELS[claim.informDelivery];
    }
    if (claim.mode === "assign") {
      return "Assigned";
    }
  }
  return STATE_LABELS[claim.state];
};

export function AgentStateMark({
  claim,
  compact = false,
}: {
  readonly claim: AgentClaim;
  readonly compact?: boolean;
}) {
  const label =
    compact && claim.state === "pr_open" ? prLabel(claim) : labelOf(claim);
  return (
    <span
      aria-label={label}
      className={cn(
        "flex max-w-full shrink-0 items-center gap-1 text-xs",
        compact
          ? "text-ink-muted"
          : "rounded-control bg-chip px-1.5 py-0.5 text-ink-secondary",
        compact && claim.state === "needs_you" && "text-attention",
        !compact && claim.state === "failed" && "[&>svg]:text-destructive"
      )}
      data-design="agent-state"
      data-state={claim.state}
      role="img"
    >
      {GLYPHS[claim.state]}
      {compact ? null : (
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
      )}
    </span>
  );
}
