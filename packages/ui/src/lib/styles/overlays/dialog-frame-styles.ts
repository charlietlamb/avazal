import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { SCRIM_BACKDROP } from "@avazal/ui/lib/popup";

export const DIALOG_FRAME_WIDTH = {
  confirm: "sm:max-w-100",
  form: "sm:max-w-120",
  picker: "sm:max-w-130",
  wide: "sm:max-w-140",
  details: "sm:max-w-150",
} as const;

export type DialogFrameWidth = keyof typeof DIALOG_FRAME_WIDTH;

export const DIALOG_FRAME = {
  root: `flex flex-col gap-4 rounded-panel border-0 bg-menu p-5 text-ink shadow-dialog ${SCRIM_BACKDROP}`,
  header: "flex items-start gap-3",
  heading: "flex min-w-0 flex-1 basis-0 flex-col gap-1",
  title: "font-semibold text-ink text-title",
  description: "text-ink-muted text-label",
  close: `-m-1 flex size-7 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-none hover:text-ink ${FOCUS_RING} [&_svg]:size-3.5`,
  note: "text-ink-subtle text-xs leading-4",
  failure:
    "flex items-start gap-2 rounded-md bg-fill-card px-3 py-2.5 ring-1 ring-border-subtle ring-inset",
  failureIcon: "flex shrink-0 pt-0.75 text-destructive [&_svg]:size-3.5",
  failureText: "flex min-w-0 flex-col gap-0.5",
  failureTitle: "font-medium text-ink-secondary text-label",
  failureReason: "text-ink-muted text-xs leading-4",
} as const;
