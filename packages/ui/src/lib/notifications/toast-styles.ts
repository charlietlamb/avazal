import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";

const BEHIND =
  "group-data-[front=false]/toast:shadow-toast-edge group-data-[expanded=false]/toast:group-data-[front=false]/toast:*:opacity-0";

const COLLAPSED_SECOND =
  "group-data-[expanded=false]/toast:group-data-[index=1]/toast:max-w-[calc(100%-16px)] group-data-[expanded=false]/toast:group-data-[index=1]/toast:opacity-80";

const COLLAPSED_THIRD =
  "group-data-[expanded=false]/toast:group-data-[index=2]/toast:max-w-[calc(100%-32px)] group-data-[expanded=false]/toast:group-data-[index=2]/toast:opacity-50";

export const TOAST_FRAME = `mx-auto flex h-9 w-120 max-w-full items-center gap-2.5 overflow-hidden rounded-md bg-raised pr-1.5 pl-3 shadow-toast transition-[max-width,opacity] *:transition-opacity has-[button]:pr-1 ${BEHIND} ${COLLAPSED_SECOND} ${COLLAPSED_THIRD}`;

export const TOAST_ICON_TONE = {
  muted: "text-icon",
  ink: "text-ink",
  destructive: "text-destructive",
} as const;

export type ToastIconTone = keyof typeof TOAST_ICON_TONE;

export const TOAST_BUTTON = `flex h-7 shrink-0 items-center rounded-sm outline-none hover:bg-alpha-4 ${FOCUS_RING}`;
