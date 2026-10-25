import { cn } from "@avazal/ui/lib/utils";
import type { AppButton, ButtonTone } from "@/chat/app-content/app-content";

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

export function BlockButton({
  button,
  size = "md",
}: {
  readonly button: AppButton;
  readonly size?: keyof typeof SIZE;
}) {
  const className = cn(
    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium text-xs leading-4 outline-none transition-[background-color,filter] focus-visible:ring-2 focus-visible:ring-ring/30",
    SIZE[size],
    TONE[button.tone]
  );
  const label = button.url === null ? button.label : `${button.label} ↗`;
  return button.url === null ? (
    <span className={className}>{label}</span>
  ) : (
    <a className={className} href={button.url} rel="noreferrer" target="_blank">
      {label}
    </a>
  );
}
