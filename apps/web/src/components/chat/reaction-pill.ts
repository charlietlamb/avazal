import { cn } from "@avazal/ui/lib/utils";

const REACTION_PILL =
  "flex h-5.5 items-center gap-1 rounded-full px-2 font-semibold text-xs ring-1 ring-inset transition-colors outline-none focus-visible:ring-ring";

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
    interactive && (own ? "hover:bg-ink/15" : "hover:bg-alpha-8")
  );
