import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { SidebarBrandControls } from "@/components/shell/sidebar-brand-controls";

export function SidebarBrand({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  return (
    <div
      className="titlebar flex h-9 shrink-0 items-center justify-between gap-2 px-2"
      data-design="sidebar-top"
    >
      <SidebarBrandControls user={user} />
    </div>
  );
}
