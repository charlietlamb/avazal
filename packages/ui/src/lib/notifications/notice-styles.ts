import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { createContext } from "react";

interface NoticeLook {
  readonly action: string;
  readonly body: string;
  readonly icon: string;
  readonly root: string;
  readonly text: string;
  readonly title: string;
}

export const NOTICE_VARIANT = {
  strip: {
    root: "flex h-9 shrink-0 items-center gap-2 border-border border-b bg-fill-card pr-4 pl-6",
    icon: "size-3.5 shrink-0 text-ink-faint",
    body: "",
    title: "",
    text: "min-w-0 flex-1 truncate text-ink-muted text-xs",
    action: `inline-flex shrink-0 items-center gap-1 rounded-xs font-medium text-ink-secondary text-xs outline-none hover:text-ink ${FOCUS_RING} [&_svg]:size-2.5 [&_svg]:text-ink-faint`,
  },
  bar: {
    root: "flex min-h-13 shrink-0 items-center justify-between gap-3 rounded-lg bg-raised py-2 pr-2.5 pl-4 shadow-card",
    icon: "size-3.5 shrink-0",
    body: "",
    title: "",
    text: "text-ink-muted text-label leading-4",
    action: "",
  },
  inline: {
    root: "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-border bg-panel px-4 py-3",
    icon: "mt-px size-3.5 shrink-0",
    body: "",
    title: "",
    text: "flex min-w-0 items-start gap-2 text-ink-secondary text-xs leading-4",
    action: "",
  },
  pane: {
    root: "flex flex-1 items-center justify-center pb-12 text-ink-faint text-label",
    icon: "size-3.5 shrink-0",
    body: "",
    title: "",
    text: "",
    action: "",
  },
  card: {
    root: "flex h-14 shrink-0 items-center gap-2.5 rounded-lg bg-panel px-4 ring-1 ring-border ring-inset",
    icon: "size-4 shrink-0 text-icon",
    body: "flex min-w-0 flex-1 flex-col gap-0.5",
    title: "truncate font-medium text-ink-secondary text-label leading-4",
    text: "truncate text-ink-subtle text-xs",
    action: "-mr-1.5 px-3",
  },
  callout: {
    root: "flex shrink-0 items-start gap-2.5 rounded-lg bg-fill-card px-3 py-2.5 ring-1 ring-border-subtle ring-inset",
    icon: "mt-0.5 size-3.5 shrink-0 text-icon",
    body: "flex min-w-0 flex-col gap-0.5",
    title: "font-medium text-ink text-label leading-4.5",
    text: "min-w-0 text-pretty text-ink-muted text-xs leading-4",
    action: "",
  },
  failure: {
    root: "flex w-110 max-w-full shrink-0 items-start gap-2 rounded-md bg-fill-card px-3 py-2.5 ring-1 ring-border-subtle ring-inset",
    icon: "mt-0.75 size-3.5 shrink-0 text-destructive",
    body: "flex min-w-0 flex-1 flex-col gap-0.5",
    title: "font-medium text-ink-secondary text-label leading-5",
    text: "text-pretty text-ink-muted text-xs leading-4",
    action: "px-3 leading-4",
  },
} as const satisfies Record<string, NoticeLook>;

export type NoticeVariant = keyof typeof NOTICE_VARIANT;

export const NoticeContext = createContext<NoticeVariant>("strip");
