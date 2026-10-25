import { cn } from "@avazal/ui/lib/utils";
import type { AppButton, ButtonTone } from "@/chat/app-content/app-content";
import { ActionSpinner, useActionScope } from "@/components/chat/block-actions";

const TONE: Record<ButtonTone, string> = {
  primary:
    "bg-action-primary text-primary-foreground shadow-action hover:brightness-110",
  danger:
    "bg-action-danger text-primary-foreground shadow-action hover:brightness-110",
  default: "text-ink shadow-line hover:bg-alpha-4",
};

const SIZE = {
  md: "h-6.5 rounded-sm px-2.5",
  sm: "h-5.5 rounded-item px-2",
} as const;

export const BLOCK_CONTROL =
  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium text-xs leading-4 outline-none transition-[background-color,filter,opacity] focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60";

export function BlockButton({
  button,
  id,
  size = "md",
}: {
  readonly button: AppButton;
  readonly id: string;
  readonly size?: keyof typeof SIZE;
}) {
  const scope = useActionScope();
  const className = cn(BLOCK_CONTROL, SIZE[size], TONE[button.tone]);
  if (button.url !== null) {
    return (
      <a
        className={className}
        href={button.url}
        rel="noreferrer"
        target="_blank"
      >
        {button.label} ↗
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
