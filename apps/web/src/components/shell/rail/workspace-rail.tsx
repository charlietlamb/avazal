import { useSyncExternalStore } from "react";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppRail } from "@/components/shell/rail/app-rail";
import type { RailTile } from "@/components/shell/rail/rail-spaces";

const subscribe = (notify: () => void) => {
  const timer = setInterval(notify, 60_000);
  return () => clearInterval(timer);
};

const daySnapshot = () => new Date().getDate();
const serverSnapshot = () => 1;

export function WorkspaceRail({
  active,
  user,
}: {
  readonly active: RailTile;
  readonly user: SidebarUserInfo | null;
}) {
  const day = useSyncExternalStore(subscribe, daySnapshot, serverSnapshot);
  return (
    <AppRail
      account={<MailAccountMenu user={user} />}
      active={active}
      now={new Date(2000, 0, day)}
      plus={null}
    />
  );
}
