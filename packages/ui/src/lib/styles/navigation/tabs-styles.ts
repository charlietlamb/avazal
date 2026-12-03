import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { createContext } from "react";

export interface TabsLook {
  readonly active: string;
  readonly count: { readonly active: string; readonly idle: string };
  readonly idle: string;
  readonly label: { readonly active: string; readonly idle: string };
  readonly list: string;
  readonly tab: string;
}

const UNDERLINE_COUNT = {
  active: "text-ink-subtle tabular-nums",
  idle: "text-ink-subtle tabular-nums",
} as const;

const NONE = { active: "", idle: "" } as const;

const TOOLBAR_COUNT =
  "min-w-[1ch] font-normal text-ink-faint text-xs tabular-nums leading-4";

const TRUNCATE = { active: "truncate", idle: "truncate" } as const;

export const TABS_LOOK = {
  underline: {
    sm: {
      list: "flex gap-4.5",
      tab: "flex h-8 items-center gap-1.5 font-medium text-xs outline-none focus-visible:text-ink [&_svg]:size-3.5 [&_svg]:shrink-0",
      active: "text-ink shadow-underline",
      idle: "text-ink-faint hover:text-ink-muted",
      count: UNDERLINE_COUNT,
      label: TRUNCATE,
    },
    md: {
      list: "flex h-9 items-center gap-4",
      tab: "flex h-9 max-w-50 shrink-0 items-center gap-1.5 font-medium text-label leading-4.5 tracking-control outline-none focus-visible:text-ink [&_svg]:size-3.5 [&_svg]:shrink-0",
      active: "text-ink shadow-underline",
      idle: "text-ink-muted hover:text-ink-secondary [&_svg]:text-ink-faint",
      count: UNDERLINE_COUNT,
      label: TRUNCATE,
    },
    section: {
      list: "flex gap-5 shadow-[inset_0_-1px_0_var(--color-border)]",
      tab: "flex h-8 shrink-0 items-center gap-1.5 font-medium text-label leading-5 outline-none focus-visible:text-ink",
      active: "text-ink shadow-underline",
      idle: "text-ink-muted hover:text-ink-secondary",
      count: {
        active: "text-2xs text-ink-muted tabular-nums",
        idle: "text-2xs text-ink-faint tabular-nums",
      },
      label: TRUNCATE,
    },
  },
  pill: {
    sm: {
      list: "flex items-center gap-1.5",
      tab: `flex h-6.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-tab px-2.5 font-medium text-xs leading-4 outline-none transition-surface hover:bg-alpha-8 ${FOCUS_RING}`,
      active:
        "bg-tab-active shadow-panel ring-1 ring-tab-edge ring-inset hover:bg-tab-active",
      idle: "",
      count: { active: "text-ink-faint", idle: "text-ink-subtle" },
      label: { active: "text-ink", idle: "text-ink-muted" },
    },
    md: {
      list: "flex items-center gap-1",
      tab: `flex h-7.5 items-center rounded-md px-2.5 text-sm leading-5 outline-none ${FOCUS_RING}`,
      active: "bg-menu-selected text-ink",
      idle: "text-ink-muted hover:text-ink-secondary",
      count: NONE,
      label: NONE,
    },
  },
  toolbar: {
    md: {
      list: "flex items-center gap-0.5",
      tab: cn(
        buttonVariants({ variant: "ghost", size: "toolbar" }),
        "px-2.5 hover:text-ink-secondary"
      ),
      active: "bg-chip text-ink hover:bg-chip hover:text-ink",
      idle: "text-ink-muted",
      count: {
        active: `${TOOLBAR_COUNT} text-ink-subtle`,
        idle: TOOLBAR_COUNT,
      },
      label: NONE,
    },
  },
  segmented: {
    md: {
      list: "flex h-7 items-center gap-0.5 rounded-control bg-alpha-4 p-0.5",
      tab: `flex h-6 items-center gap-1.5 rounded-item px-2.5 font-medium text-label leading-4 outline-none ${FOCUS_RING}`,
      active: "bg-panel text-ink shadow-xs",
      idle: "text-ink-muted hover:text-ink",
      count: { active: "text-ink-faint", idle: "text-ink-subtle" },
      label: NONE,
    },
  },
} as const satisfies Record<string, Record<string, TabsLook>>;

type Looks = typeof TABS_LOOK;

export type TabsVariant = keyof Looks;

export type TabsSize<Variant extends TabsVariant> = keyof Looks[Variant];

export interface TabsContextValue {
  readonly look: TabsLook;
  readonly variant: TabsVariant;
}

export const TabsContext = createContext<TabsContextValue>({
  look: TABS_LOOK.underline.sm,
  variant: "underline",
});

export const TabContext = createContext(false);
