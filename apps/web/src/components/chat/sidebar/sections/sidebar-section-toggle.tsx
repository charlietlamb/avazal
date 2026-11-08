import { CaretRightIcon } from "@phosphor-icons/react";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import { useSidebarEdit } from "@/chat/sidebar/use-sidebar-sections";

export function SidebarSectionToggle({
  group,
}: {
  readonly group: SidebarGroup;
}) {
  const edit = useSidebarEdit();
  return (
    <h3 className="font-medium text-ink-faint text-xs">
      <button
        aria-expanded={!group.collapsed}
        className="flex items-center gap-1 rounded-sm outline-none hover:text-ink-muted focus-visible:text-ink-muted"
        onClick={() =>
          edit.mutate({
            _tag: "Collapse",
            sectionId: group.section.id,
            collapsed: !group.collapsed,
          })
        }
        type="button"
      >
        {group.label}
        {group.collapsed ? (
          <CaretRightIcon
            aria-hidden="true"
            className="size-2.5"
            weight="bold"
          />
        ) : null}
      </button>
    </h3>
  );
}
