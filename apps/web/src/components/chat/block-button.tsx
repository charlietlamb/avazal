import { SOFT_FILL } from "@avazal/ui/lib/button-variants";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import {
  CopyIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import type { AppButton, ButtonTone } from "@/chat/app-content/app-content";
import { ActionSpinner } from "@/components/chat/action-spinner";
import { useActionScope } from "@/components/chat/block-actions";

const ICONS: Readonly<Record<string, typeof CopyIcon>> = {
  thumbs_up: ThumbsUpIcon,
  thumbs_down: ThumbsDownIcon,
  copy: CopyIcon,
  trash: TrashIcon,
};

const LOOK = {
  md: {
    base: "h-7 gap-1 rounded-control px-3 text-label leading-4 tracking-control",
    arrow: "text-ink-faint text-xs leading-4",
    tone: {
      primary: "bg-brand text-primary-foreground hover:bg-brand/90",
      default: cn(SOFT_FILL, "text-ink-menu"),
      danger: cn(SOFT_FILL, "text-destructive"),
    },
  },
  sm: {
    base: "h-5.5 gap-1.5 rounded-item px-2 text-xs leading-4",
    arrow: "",
    tone: {
      primary: "bg-brand text-primary-foreground hover:bg-brand/90",
      danger: cn(SOFT_FILL, "text-destructive"),
      default: cn(SOFT_FILL, "text-ink-menu"),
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
  const Icon = button.icon && button.icon in ICONS ? ICONS[button.icon] : null;
  const content = Icon ? (
    <>
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{button.label}</span>
    </>
  ) : (
    button.label
  );
  const className = cn(
    BLOCK_CONTROL,
    look.base,
    look.tone[button.tone],
    Icon && "w-7 justify-center px-0"
  );
  if (button.url !== null) {
    return (
      <a
        className={className}
        href={button.url}
        rel="noreferrer"
        target="_blank"
        title={button.label}
      >
        {content}
        <span className={look.arrow}>↗</span>
      </a>
    );
  }
  if (scope.mode === "none") {
    return <span className={className}>{content}</span>;
  }
  const pending = scope.pending === id;
  return (
    <button
      aria-busy={pending}
      className={className}
      disabled={scope.pending !== null}
      onClick={() => scope.run(id, button.action, button.confirm)}
      title={button.label}
      type="button"
    >
      {pending ? <ActionSpinner /> : null}
      {content}
    </button>
  );
}
