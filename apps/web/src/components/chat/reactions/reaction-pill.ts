import { cn } from "@avazal/ui/lib/utils";

const REACTION_PILL =
  "flex h-5.5 items-center gap-1 rounded-sm px-2 font-semibold text-xs ring-1 ring-inset outline-none transition-[color,background-color,box-shadow,scale] duration-150 ease-out focus-visible:ring-ring";

export const reactionPill = ({
  interactive,
  own,
}: {
  readonly interactive: boolean;
  readonly own: boolean;
}) =>
  cn(
    REACTION_PILL,
    own
      ? "bg-ink/10 text-ink ring-ink/25"
      : "bg-alpha-4 text-ink-muted ring-border",
    interactive && [
      "active:scale-97",
      own ? "hover:bg-ink/15" : "hover:bg-alpha-8",
    ]
  );
