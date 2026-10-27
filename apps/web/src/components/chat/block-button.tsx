import { SOFT_FILL } from "@avazal/ui/lib/button-variants";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { AppButton, ButtonTone } from "@/chat/app-content/app-content";
import { ActionSpinner, useActionScope } from "@/components/chat/block-actions";

const FILLED = "text-primary-foreground shadow-action hover:brightness-110";

const LOOK = {
  md: {
    base: "h-7 gap-1 rounded-control px-3 text-label leading-4",
    arrow: "text-ink-faint text-xs leading-4",
    tone: {
      primary: "bg-action-primary text-primary-foreground hover:brightness-110",
      default: cn(SOFT_FILL, "text-ink-menu"),
      danger: cn(SOFT_FILL, "text-destructive"),
    },
  },
  sm: {
    base: "h-5.5 gap-1.5 rounded-item px-2 text-xs leading-4",
    arrow: "",
    tone: {
      primary: cn("bg-action-primary", FILLED),
      danger: cn("bg-action-danger", FILLED),
      default: "text-ink shadow-line hover:bg-alpha-4",
    },
  },
} satisfies Record<
  string,
  { arrow: string; base: string; tone: Record<ButtonTone, string> }
>;

export const BLOCK_CONTROL = `inline-flex shrink-0 items-center whitespace-nowrap font-medium outline-none transition-[background-color,filter,opacity] ${FOCUS_RING} disabled:opacity-60`;

export function BlockButton({
  button,
  id,
  size = "md",
}: {
  readonly button: AppButton;
  readonly id: string;
  readonly size?: keyof typeof LOOK;
}) {
  const scope = useActionScope();
  const look = LOOK[size];
  const className = cn(BLOCK_CONTROL, look.base, look.tone[button.tone]);
  if (button.url !== null) {
    return (
      <a
        className={className}
        href={button.url}
        rel="noreferrer"
        target="_blank"
      >
        {button.label}
        <span className={look.arrow}>↗</span>
      </a>
    );
  }
  if (scope.mode === "none") {
    return <span className={className}>{button.label}</span>;
  }
  const pending = scope.pending === id;
  return (
    <button
      aria-busy={pending}
      className={className}
      disabled={scope.pending !== null}
      onClick={() => scope.run(id, button.action, button.confirm)}
      type="button"
    >
      {pending ? <ActionSpinner /> : null}
      {button.label}
    </button>
  );
}
