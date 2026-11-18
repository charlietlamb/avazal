import { KbdKeys } from "@avazal/ui/components/kbd";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import type { ReactNode } from "react";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";

export function SidebarJumpKey({ children }: { readonly children: ReactNode }) {
  const keys = useFirstKeysOf(["chat.jumpNewest"]);
  if (keys.length === 0) {
    return children;
  }
  return (
    <SidebarItem.Slot data-design="jump-newest" variant="count">
      <KbdKeys keys={keys} />
    </SidebarItem.Slot>
  );
}
