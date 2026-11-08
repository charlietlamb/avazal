import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT, MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { type LinkTarget, useOpenLink } from "@/chat/connect/provider-links";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ChannelLinkItem({
  icon,
  label,
  to,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly to: LinkTarget;
}) {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <DropdownMenuItem onClick={() => open(to)}>
      <span className={cn(MENU_ICON, "flex items-center justify-center")}>
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <LinkOutLabel className={cn(MENU_HINT, "[&_svg]:size-2.5")} />
    </DropdownMenuItem>
  );
}
