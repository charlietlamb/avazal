import {
  CheckCircleIcon,
  CircleNotchIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";

const ICONS = {
  pending: (
    <CircleNotchIcon className="size-4 animate-spin text-ink-muted motion-reduce:animate-none" />
  ),
  ok: <CheckCircleIcon className="size-4 text-success" weight="fill" />,
  error: (
    <WarningCircleIcon className="size-4 text-destructive" weight="fill" />
  ),
} as const;

export function PendingNote({
  children,
  title,
  tone = "pending",
}: {
  readonly children: ReactNode;
  readonly title: string;
  readonly tone?: keyof typeof ICONS;
}) {
  return (
    <div
      className="flex items-start gap-2.5 rounded-control bg-alpha-4 p-3"
      data-connect-status={tone}
    >
      <span aria-hidden="true" className="flex shrink-0 pt-0.5">
        {ICONS[tone]}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium text-ink text-label leading-5">{title}</p>
        <p className="text-ink-faint text-xs leading-4">{children}</p>
      </div>
    </div>
  );
}
