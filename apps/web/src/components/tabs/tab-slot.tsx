import { CountBadge } from "@avazal/ui/components/count-badge";
import { UnreadDot } from "@avazal/ui/components/unread-dot";
import { cn } from "@avazal/ui/lib/utils";
import type { MouseEvent } from "react";
import { CloseIcon } from "@/components/mail/nav-icons";
import type { TabIndicator } from "@/components/tabs/tab-view";

function Indicator({ indicator }: { readonly indicator: TabIndicator }) {
  if (indicator.kind === "count") {
    return <CountBadge count={indicator.count} />;
  }
  return <UnreadDot />;
}

interface TabClose {
  readonly label: string;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
}

export function TabSlot({
  active,
  close = null,
  indicator,
}: {
  readonly active: boolean;
  readonly close?: TabClose | null;
  readonly indicator: TabIndicator | null;
}) {
  const closable = close !== null;
  return (
    <span className="relative flex h-4.5 min-w-4.5 shrink-0 items-center justify-center">
      {indicator === null ? null : (
        <span
          className={cn(
            "flex items-center justify-center",
            closable &&
              "group-focus-within/tab:invisible group-hover/tab:invisible",
            closable && active && "invisible"
          )}
        >
          <Indicator indicator={indicator} />
        </span>
      )}
      {close === null ? null : (
        <button
          aria-label={close.label}
          className={cn(
            "absolute inset-0 items-center justify-center rounded-tile text-ink-muted outline-none hover:bg-alpha-8 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30",
            active
              ? "flex"
              : "hidden group-focus-within/tab:flex group-hover/tab:flex"
          )}
          data-tab-close=""
          onClick={close.onClose}
          type="button"
        >
          <CloseIcon />
        </button>
      )}
    </span>
  );
}
