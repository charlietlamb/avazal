const SLOT_TEXT = "text-xs text-ink-faint tabular-nums leading-4";

export const SIDEBAR_ITEM_SLOT = {
  count: `flex h-4 min-w-4.5 shrink-0 items-center justify-end font-medium ${SLOT_TEXT}`,
  time: `w-7 shrink-0 text-right font-normal ${SLOT_TEXT}`,
} as const;

export type SidebarItemSlotVariant = keyof typeof SIDEBAR_ITEM_SLOT;
