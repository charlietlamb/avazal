import { SidebarGroup } from "@/components/sidebar/sidebar-group";
import { SidebarHeading } from "@/components/sidebar/sidebar-heading";
import { SidebarItem } from "@/components/sidebar/sidebar-item";
import { SidebarLink } from "@/components/sidebar/sidebar-link";
import { SidebarRoot } from "@/components/sidebar/sidebar-root";
import { SidebarSpacer } from "@/components/sidebar/sidebar-spacer";
import { SidebarUser } from "@/components/sidebar/sidebar-user";

export const Sidebar = Object.assign(SidebarRoot, {
  Group: SidebarGroup,
  Heading: SidebarHeading,
  Item: SidebarItem,
  Link: SidebarLink,
  Spacer: SidebarSpacer,
  User: SidebarUser,
});
