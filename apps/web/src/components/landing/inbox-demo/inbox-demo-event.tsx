import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { DemoPerson } from "@/components/landing/inbox-demo/inbox-demo-data";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function InboxDemoEvent({
  who,
  action,
  time,
  className,
  children,
}: {
  readonly who: DemoPerson;
  readonly action: string;
  readonly time: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={cn("flex gap-3", className)}>
      <PersonAvatar className="mt-0.5" person={who} size={18} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3 text-[13px]/5">
          <span className="text-ink-muted">
            <span className="font-medium text-ink">{who.name}</span> {action}
          </span>
          <span className="text-ink-subtle text-xs tabular-nums">{time}</span>
        </div>
        {children}
      </div>
    </div>
  );
}
