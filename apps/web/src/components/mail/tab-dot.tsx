import type { Tab } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { TABS } from "@/mail/tabs";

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
      className={cn(
        "size-[7px] shrink-0 rounded-[2px]",
        TABS[tab].dot,
        className
      )}
    />
  );
}
