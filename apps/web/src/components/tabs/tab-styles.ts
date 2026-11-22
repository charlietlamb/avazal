export const TAB_FOCUS_RING =
  "focus-visible:ring-1 focus-visible:ring-ink-muted focus-visible:ring-inset";

const LINK_FOCUS_RING =
  "has-[[data-tab-link]:focus-visible]:ring-1 has-[[data-tab-link]:focus-visible]:ring-ink-muted has-[[data-tab-link]:focus-visible]:ring-inset";

export const TAB = `group/tab relative flex h-7 w-48 min-w-26 shrink items-center gap-2 rounded-control pr-2 pl-2.5 font-medium text-ink-muted text-label leading-5 tracking-control outline-none ${TAB_FOCUS_RING} ${LINK_FOCUS_RING}`;

export const INACTIVE_TAB = "hover:bg-tab-hover hover:transition-surface";

export const ACTIVE_TAB = "bg-tab-active text-ink";

export const TAB_LINK =
  "flex h-full min-w-0 flex-1 items-center gap-2 outline-none";

export const TAB_TITLE =
  "fade-end -mr-1.5 min-w-0 flex-1 overflow-hidden whitespace-nowrap pr-3";

export const TAB_MARK =
  "flex size-4 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5 [&_svg]:shrink-0";

export const ACTIVE_TAB_MARK = "text-ink";

export const TAB_OVERFLOW = `ml-auto flex h-8 min-w-12 shrink-0 items-center justify-center gap-1.25 rounded-item bg-tab px-2.5 font-medium text-ink-muted text-xs tabular-nums leading-4 outline-none transition-surface hover:bg-tab-hover ${TAB_FOCUS_RING} data-popup-open:bg-tab-hover`;

export const INDICATOR_TONE = {
  count: "font-medium text-ink",
  dot: "font-medium",
} as const;
