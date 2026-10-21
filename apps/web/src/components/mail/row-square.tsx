import type { Tab } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { TABS } from "@/mail/tabs";

export function RowSquare({ tab }: { readonly tab: Tab | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-[7px] shrink-0 rounded-[2px]",
        tab === null ? null : TABS[tab].dot
      )}
    />
  );
}
