import {
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { cn } from "@avazal/ui/lib/utils";
import { KeyboardIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { use } from "react";
import type { Session } from "@/ledger/api/contract/workspace";
import {
  profileGlyph,
  settingsGlyph,
  signOutGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { MENU_PANEL, MENU_ROW } from "@/ledger/components/menu/menu-row";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { AccountContext } from "@/ledger/components/shell/account-context";
import { setDashboardMenuOpen } from "@/ledger/features/command-menu/dashboard-menu-store";

export function ProfileMenu({ session }: { readonly session: Session }) {
  const navigate = useNavigate();
  const { setOpenMobile } = useSidebar();
  const mod = useMetaKeyLabel();
  const account = use(AccountContext);
  return (
    <Menu.Popup align="start" className="w-70" side="top">
      <div className="flex items-center gap-2.5 px-2 py-2">
        <PersonAvatar person={session.person} size={32} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-ink text-ui">
            {session.person.name}
          </span>
          <span className="truncate text-ink-faint text-xs">
            {session.workspace.name}
          </span>
        </div>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <Menu.Item
          className="h-8"
          onClick={() => {
            setOpenMobile(false);
            navigate({ to: "/settings/profile" });
          }}
        >
          <Icon className="text-icon" glyph={profileGlyph} size={14} />
          Edit profile
        </Menu.Item>
        <Menu.Item
          className="h-8"
          onClick={() => {
            setOpenMobile(false);
            navigate({ to: "/settings/general" });
          }}
        >
          <Icon className="text-icon" glyph={settingsGlyph} size={14} />
          Settings
        </Menu.Item>
        <Menu.Item
          className="h-8"
          onClick={() => {
            setOpenMobile(false);
            setDashboardMenuOpen(true);
          }}
        >
          <KeyboardIcon aria-hidden="true" />
          Command menu
          <DropdownMenuShortcut keys={`${mod}+K`} />
        </Menu.Item>
        {account && (
          <account.Switcher
            className={MENU_PANEL}
            rowClassName={cn(MENU_ROW, "h-8")}
          />
        )}
      </DropdownMenuGroup>
      {account && (
        <>
          <DropdownMenuSeparator />
          <Menu.Item className="h-8" onClick={() => account.signOut()}>
            <Icon className="text-icon" glyph={signOutGlyph} size={14} />
            <span className="shrink-0">Sign out</span>
            <span className="ml-auto min-w-0 truncate text-ink-subtle text-xs">
              {session.person.name}
            </span>
          </Menu.Item>
        </>
      )}
    </Menu.Popup>
  );
}
