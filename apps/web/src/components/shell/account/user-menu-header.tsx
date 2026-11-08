import { AccountMenuHeader } from "@/components/shell/account/account-menu-header";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { useActiveWorkspaceName } from "@/components/shell/account/use-active-workspace-name";

export function UserMenuHeader({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  const workspace = useActiveWorkspaceName();
  if (user === null) {
    return null;
  }
  return (
    <AccountMenuHeader
      detail={workspace}
      email={user.email}
      image={user.image ?? null}
      name={user.name || user.email}
    />
  );
}
