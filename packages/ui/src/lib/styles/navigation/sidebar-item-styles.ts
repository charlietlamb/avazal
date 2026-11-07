const SLOT_TEXT =
  "font-normal text-2xs text-ink-faint tabular-nums leading-3.5";

export const SIDEBAR_ITEM_SLOT = {
  count: `flex h-4.5 min-w-4.5 shrink-0 items-center justify-center ${SLOT_TEXT}`,
  time: `w-7 shrink-0 text-right ${SLOT_TEXT}`,
  note: "shrink-0 font-normal text-2xs text-ink-subtle leading-3.5",
} as const;

export type SidebarItemSlotVariant = keyof typeof SIDEBAR_ITEM_SLOT;
