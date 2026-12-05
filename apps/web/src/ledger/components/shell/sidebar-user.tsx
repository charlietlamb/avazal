import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { use } from "react";
import {
  profileGlyph,
  settingsGlyph,
  signOutGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SignOutContext } from "@/ledger/components/shell/sign-out-context";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function SidebarUser() {
  const navigate = useNavigate();
  const signOut = use(SignOutContext);
  const { setOpenMobile } = useSidebar();
  const { data: session } = useSuspenseQuery(sessionOptions());
  const openSettings = (to: "/settings/general" | "/settings/profile") => {
    setOpenMobile(false);
    return navigate({ to });
  };
  return (
    <Menu>
      <Menu.Trigger
        className={cn(
          "mt-0.5 flex h-10 w-full shrink-0 cursor-default items-center gap-2.5 rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4",
          FOCUS_RING_INSET,
          "focus-visible:outline-hidden focus-visible:ring-foreground"
        )}
      >
        <PersonAvatar person={session.person} />
        <span className="truncate font-medium text-ink-body text-label/4.5">
          {session.person.name}
        </span>
      </Menu.Trigger>
      <Menu.Popup align="start" className="w-60 p-1" side="top">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <PersonAvatar person={session.person} size={32} />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-semibold text-ink text-label/4.5">
              {session.person.name}
            </span>
            <span className="truncate text-2xs/3.5 text-ink-faint">
              {session.workspace.name}
            </span>
          </div>
        </div>
        <DropdownMenuSeparator />
        <Menu.Item onClick={() => openSettings("/settings/profile")}>
          <Icon className="text-icon" glyph={profileGlyph} size={14} />
          Profile
        </Menu.Item>
        <Menu.Item onClick={() => openSettings("/settings/general")}>
          <Icon className="text-icon" glyph={settingsGlyph} size={14} />
          Settings
        </Menu.Item>
        {signOut ? (
          <>
            <DropdownMenuSeparator />
            <Menu.Item
              disabled={signOut.isPending}
              onClick={() => {
                setOpenMobile(false);
                signOut.run();
              }}
            >
              <Icon className="text-icon" glyph={signOutGlyph} size={14} />
              Sign out
            </Menu.Item>
          </>
        ) : null}
      </Menu.Popup>
    </Menu>
  );
}
