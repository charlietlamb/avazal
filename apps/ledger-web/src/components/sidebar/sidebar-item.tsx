import type { ReactNode } from "react";
import type { Glyph } from "@/components/icon/glyph";
import { Icon } from "@/components/icon/icon";
import {
  SIDEBAR_ITEM,
  SIDEBAR_ITEM_ICON,
} from "@/components/sidebar/sidebar-item-styles";

export function SidebarItem({
  glyph,
  children,
}: {
  readonly glyph: Glyph;
  readonly children: ReactNode;
}) {
  return (
    <span aria-disabled className={SIDEBAR_ITEM}>
      <Icon className={SIDEBAR_ITEM_ICON} glyph={glyph} />
      {children}
    </span>
  );
}
