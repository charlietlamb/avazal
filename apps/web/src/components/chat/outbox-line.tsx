import { cn } from "@avazal/ui/lib/utils";
import { Fragment, type ReactNode } from "react";
import {
  AlertIcon,
  ClockIcon,
} from "@/components/chat/composer/composer-icons";
import { DotSeparator } from "@/components/chat/dot-separator";

export interface OutboxAction {
  readonly busy?: boolean;
  readonly label: string;
  readonly onClick: () => void;
  readonly primary?: boolean;
}

const TONE = {
  waiting: {
    icon: (
      <ClockIcon className="shrink-0 text-ink-faint" height={12} width={12} />
    ),
    role: "status",
    text: "text-ink-faint",
  },
  syncing: { icon: null, role: "status", text: "text-ink-subtle" },
  failed: {
    icon: <AlertIcon className="shrink-0 text-destructive" strokeWidth="1.4" />,
    role: "alert",
    text: "text-destructive",
  },
  unsure: {
    icon: <AlertIcon className="shrink-0 text-warning" strokeWidth="1.4" />,
    role: "status",
    text: "text-ink-muted",
  },
} as const satisfies Record<
  string,
  { icon: ReactNode; role: "alert" | "status"; text: string }
>;

export type OutboxTone = keyof typeof TONE;

export function OutboxLine({
  actions = [],
  text,
  tone,
}: {
  readonly actions?: readonly OutboxAction[];
  readonly text: string;
  readonly tone: OutboxTone;
}) {
  const { icon, role, text: textClass } = TONE[tone];
  return (
    <p className="flex h-4.5 shrink-0 items-center gap-2 text-xs" role={role}>
      {icon}
      <span className={textClass}>{text}</span>
      {actions.map((action) => (
        <Fragment key={action.label}>
          <DotSeparator />
          <button
            aria-busy={action.busy}
            className={cn(
              "rounded-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50",
              action.primary ? "text-ink-menu" : "text-ink-muted"
            )}
            disabled={action.busy}
            onClick={action.onClick}
            type="button"
          >
            {action.label}
          </button>
        </Fragment>
      ))}
    </p>
  );
}
