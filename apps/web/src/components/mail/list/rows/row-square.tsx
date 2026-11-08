import type { Tab } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { TABS } from "@/mail/inbox/tabs";

export function RowSquare({ tab }: { readonly tab: Tab | null }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        tab === null ? null : TABS[tab].dot
      )}
    />
  );
}
