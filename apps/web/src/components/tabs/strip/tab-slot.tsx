import { Kbd } from "@avazal/ui/components/kbd";
import { cn } from "@avazal/ui/lib/utils";
import type { MouseEvent } from "react";
import { TabActionSlot } from "@/components/tabs/tab-action-slot";
import { TabCloseButton } from "@/components/tabs/tab-close-button";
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
    <TabActionSlot>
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
          <TabCloseButton
            aria-label={close.label}
            className={cn(
              "outline-none",
              TAB_FOCUS_RING,
              active
                ? "flex"
                : "hidden group-focus-within/tab:flex group-hover/tab:flex"
            )}
            data-tab-close=""
            onClick={close.onClose}
          />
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
    </TabActionSlot>
  );
}
