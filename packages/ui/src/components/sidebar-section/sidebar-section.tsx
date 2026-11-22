import { SidebarSectionMore } from "@avazal/ui/components/sidebar-section/sidebar-section-more";
import { SidebarSectionRoot } from "@avazal/ui/components/sidebar-section/sidebar-section-root";
import { SidebarSectionSkeleton } from "@avazal/ui/components/sidebar-section/sidebar-section-skeleton";

export const SidebarSection = Object.assign(SidebarSectionRoot, {
  More: SidebarSectionMore,
  Skeleton: SidebarSectionSkeleton,
});
