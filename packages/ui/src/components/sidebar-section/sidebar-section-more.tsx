import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";

export function SidebarSectionMore({
  hidden,
  onShow,
}: {
  readonly hidden: number;
  readonly onShow: () => void;
}) {
  if (hidden === 0) {
    return null;
  }
  return (
    <SidebarItem>
      <SidebarItem.Button
        className="h-7 pl-8 text-ink-muted text-xs"
        onClick={onShow}
      >
        Show {hidden} more
      </SidebarItem.Button>
    </SidebarItem>
  );
}
