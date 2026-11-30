import { Kbd } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import type { MouseEvent } from "react";
import { CloseIcon } from "@/components/icons/app-icons";
import { TabIndicatorMark } from "@/components/tabs/tab-indicator-mark";
import { TAB_FOCUS_RING } from "@/components/tabs/tab-styles";
import type { TabIndicator } from "@/tabs/bar/tab-indicator";

interface TabClose {
  readonly label: string;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
}

export function TabSlot({
  active,
  close = null,
  digit = null,
  hinting = false,
  indicator,
}: {
  readonly active: boolean;
  readonly close?: TabClose | null;
  readonly digit?: number | null;
  readonly hinting?: boolean;
  readonly indicator: TabIndicator | null;
}) {
  const closable = close !== null;
  const showDigit = hinting && digit !== null;
  return (
    <span className="relative flex h-4.5 min-w-4.5 shrink-0 items-center justify-center">
      <span
        className={cn(
          "flex h-full min-w-4.5 items-center justify-center transition-opacity",
          showDigit && "opacity-0"
        )}
      >
        {indicator === null ? null : (
          <span
            className={cn(
              "flex items-center justify-center",
              closable &&
                "group-focus-within/tab:invisible group-hover/tab:invisible",
              closable && active && "invisible"
            )}
          >
            <TabIndicatorMark indicator={indicator} />
          </span>
        )}
        {close === null ? null : (
          <button
            aria-label={close.label}
            className={cn(
              "absolute inset-0 items-center justify-center rounded-tile text-ink-muted outline-none hover:bg-alpha-8 hover:text-ink",
              TAB_FOCUS_RING,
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
      {digit === null ? null : (
        <Kbd
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 m-auto opacity-0 transition-opacity",
            showDigit && "opacity-100"
          )}
          data-tab-digit={digit}
        >
          {digit}
        </Kbd>
      )}
    </span>
  );
}
