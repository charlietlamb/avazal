export const TAB_FOCUS_RING =
  "focus-visible:ring-1 focus-visible:ring-ink-muted focus-visible:ring-inset";

const LINK_FOCUS_RING =
  "has-[[data-tab-link]:focus-visible]:ring-1 has-[[data-tab-link]:focus-visible]:ring-ink-muted has-[[data-tab-link]:focus-visible]:ring-inset";

export const TAB = `group/tab relative flex h-7 w-48 min-w-26 shrink items-center gap-2 rounded-md bg-tab pr-2 pl-2.5 font-medium text-ink-secondary text-label leading-5 outline-none transition-surface hover:bg-tab-hover ${TAB_FOCUS_RING} ${LINK_FOCUS_RING}`;

export const ACTIVE_TAB =
  "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:bg-tab-active";

export const TAB_LINK =
  "flex h-full min-w-0 flex-1 items-center gap-2 outline-none";

export const TAB_TITLE =
  "fade-end min-w-0 flex-1 overflow-hidden whitespace-nowrap";

export const TAB_MARK =
  "flex size-4 shrink-0 items-center justify-center text-icon [&_svg]:size-3.5 [&_svg]:shrink-0";

export const ACTIVE_TAB_MARK = "text-ink";

export const TAB_OVERFLOW = `flex h-7 min-w-12 shrink-0 items-center justify-center gap-1.25 rounded-md bg-tab px-2.5 font-medium text-ink-muted text-xs tabular-nums leading-4 outline-none transition-surface hover:bg-tab-hover ${TAB_FOCUS_RING} data-popup-open:bg-tab-hover`;

export const INDICATOR_TONE = {
  count: "font-medium text-ink",
  dot: "font-medium",
} as const;
