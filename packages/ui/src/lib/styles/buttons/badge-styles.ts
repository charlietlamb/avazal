import { cn } from "@avazal/ui/lib/utils";

const COUNT =
  "flex h-4 min-w-4.5 shrink-0 items-center justify-center px-1.25 font-semibold text-2xs tabular-nums";

const OUTLINED =
  "flex shrink-0 items-center bg-alpha-4 ring-1 ring-border ring-inset";

const DOT = "block shrink-0 rounded-full bg-ink-muted";

const BADGE_VARIANT = {
  count: `${COUNT} rounded-full bg-ink text-background leading-3`,
  tally: `${COUNT} rounded-tile bg-selected text-ink leading-3.5`,
  "rail-count":
    "flex h-3.5 min-w-3.5 shrink-0 items-center justify-center rounded-full bg-chip px-1 font-semibold text-3xs text-ink-secondary tabular-nums leading-3.5",
  app: "flex h-4 items-center rounded-tile bg-chip px-1 font-semibold text-3xs text-ink-muted leading-3 tracking-[0.04em]",
  status:
    "skeleton:skeleton-block inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border border-border bg-selected px-2 font-medium text-ink-secondary text-xs leading-4",
  dot: `${DOT} size-1.5`,
  "ringed-dot": `${DOT} size-1.75 ring-2 ring-background`,
} as const;

const BADGE_SIZED = {
  chip: {
    sm: `${OUTLINED} rounded-sm font-medium text-ink-muted h-4.5 px-1.5 text-2xs leading-3.5`,
    md: `${OUTLINED} rounded-sm font-medium text-ink-muted h-5 px-1.75 text-xs`,
  },
  org: {
    sm: `${OUTLINED} h-4 gap-1 rounded-tile pr-1.25 pl-0.5`,
    md: `${OUTLINED} h-5 gap-1.25 rounded-sm pr-1.75 pl-0.75`,
  },
} as const;

const BADGE_TONE = {
  state: {
    ai: "bg-chip-ai text-chip-ai-ink",
    waiting: "bg-chip-waiting text-chip-waiting-ink",
    attention: "bg-attention-surface text-attention",
    neutral: "bg-chip text-ink-muted",
  },
  file: {
    pdf: "bg-file-pdf text-file-pdf-foreground",
    sheet: "bg-file-csv text-file-csv-foreground",
    neutral: "bg-selected text-ink-muted",
  },
} as const;

const BADGE_TONED = {
  state:
    "flex h-4.5 shrink-0 items-center rounded-tile px-1.5 font-medium text-2xs leading-3.5",
  file: "flex size-5.5 shrink-0 items-center justify-center rounded font-semibold text-badge tracking-wide",
} as const;

type Toned = keyof typeof BADGE_TONED;

export type BadgeTone<Variant extends Toned> =
  keyof (typeof BADGE_TONE)[Variant];

type BadgeSize = "sm" | "md";

export type BadgeLook =
  | {
      readonly size?: never;
      readonly tone?: never;
      readonly variant: keyof typeof BADGE_VARIANT;
    }
  | {
      readonly size: BadgeSize;
      readonly tone?: never;
      readonly variant: keyof typeof BADGE_SIZED;
    }
  | {
      readonly size?: never;
      readonly tone: BadgeTone<"state">;
      readonly variant: "state";
    }
  | {
      readonly size?: never;
      readonly tone: BadgeTone<"file">;
      readonly variant: "file";
    };

const lookClass = (look: BadgeLook): string => {
  switch (look.variant) {
    case "chip":
    case "org":
      return BADGE_SIZED[look.variant][look.size];
    case "state":
      return cn(BADGE_TONED.state, BADGE_TONE.state[look.tone]);
    case "file":
      return cn(BADGE_TONED.file, BADGE_TONE.file[look.tone]);
    default:
      return BADGE_VARIANT[look.variant];
  }
};

export const badgeClass = (look: BadgeLook, className?: string) =>
  cn(lookClass(look), className);

export const BADGE_DOT = {
  ok: "bg-success",
  busy: "animate-pulse bg-ink-faint motion-reduce:animate-none",
  warning: "bg-warning",
  error: "bg-destructive",
  neutral: "bg-ink-faint",
} as const;

export type StatusTone = keyof typeof BADGE_DOT;
