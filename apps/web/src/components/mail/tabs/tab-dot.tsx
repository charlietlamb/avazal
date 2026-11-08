import type { Tab } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { TABS } from "@/mail/inbox/tabs";

export function TabDot({
  tab,
  className,
}: {
  readonly tab: Tab;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("size-1.75 shrink-0 rounded-2xs", TABS[tab].dot, className)}
    />
  );
}
