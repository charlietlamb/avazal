import { cn } from "@avazal/ui/lib/utils";
import type { LinkTarget } from "@/chat/provider-links";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { NOTICE_ACTION } from "@/components/chat/notice-strip";

export function NoticeLinkOut({ to }: { readonly to: LinkTarget }) {
  return (
    <LinkOutLabel
      className={cn(NOTICE_ACTION, "[&_svg]:size-2.5 [&_svg]:text-ink-faint")}
      to={to}
    />
  );
}
