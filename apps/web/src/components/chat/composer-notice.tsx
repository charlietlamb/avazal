import { cn } from "@avazal/ui/lib/utils";
import type { ComponentType, ReactNode, SVGProps } from "react";

export function ComposerNotice({
  action,
  detail,
  icon: Icon,
  title,
}: {
  readonly action?: ReactNode;
  readonly detail: string;
  readonly icon: ComponentType<SVGProps<SVGSVGElement>>;
  readonly title: string;
}) {
  return (
    <div
      className={cn(
        "flex h-14 shrink-0 items-center gap-2.5 rounded-lg border border-border bg-panel pl-4",
        action === undefined ? "pr-4" : "pr-2.5"
      )}
    >
      <Icon className="text-icon" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate font-medium text-ink-secondary text-label leading-4">
          {title}
        </p>
        <p className="truncate text-ink-subtle text-xs">{detail}</p>
      </div>
      {action}
    </div>
  );
}
