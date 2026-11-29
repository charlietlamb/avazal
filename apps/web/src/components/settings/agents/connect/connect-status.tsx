import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { ConnectHeader } from "@/components/settings/agents/connect/connect-header";

export const NOTE_ACTION =
  "rounded-xs text-ink-muted outline-none hover:text-ink focus-visible:text-ink focus-visible:underline";

const ICONS = {
  pending: (
    <CircleNotchIcon className="size-4 animate-spin text-ink-muted motion-reduce:animate-none" />
  ),
  ok: <CheckCircleIcon className="size-4 text-success" weight="fill" />,
  error: (
    <WarningCircleIcon className="size-4 text-destructive" weight="fill" />
  ),
} as const;

export function ConnectStatus({
  actions,
  children,
  harness,
  headline,
  note,
  title,
  tone,
}: {
  readonly actions: ReactNode;
  readonly children: ReactNode;
  readonly harness: HarnessId | null;
  readonly headline: string;
  readonly note?: ReactNode;
  readonly title: string;
  readonly tone: keyof typeof ICONS;
}) {
  return (
    <>
      <ConnectHeader harness={harness} title={title} />
      <div className="flex items-start gap-3" data-connect-status={tone}>
        <span className="flex shrink-0 pt-0.5">{ICONS[tone]}</span>
        <div className="flex min-w-0 flex-col gap-1 text-label leading-5">
          <p className="font-medium text-ink">{headline}</p>
          <p className="text-ink-muted">{children}</p>
        </div>
      </div>
      <footer className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-xs">{note}</span>
        {actions}
      </footer>
    </>
  );
}
