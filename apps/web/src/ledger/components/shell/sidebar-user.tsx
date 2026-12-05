import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { use } from "react";
import {
  profileGlyph,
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
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <Menu>
      <Menu.Trigger className="mt-0.5 flex h-10 w-full shrink-0 cursor-default items-center gap-2.5 rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4">
        <PersonAvatar person={session.person} />
        <span className="truncate font-medium text-ink-body text-label/4.5">
          {session.person.name}
        </span>
      </Menu.Trigger>
      <Menu.Popup align="start" className="w-56 p-1" side="top">
        <Menu.Item onClick={() => navigate({ to: "/settings/profile" })}>
          <Icon className="text-icon" glyph={profileGlyph} size={14} />
          Profile
        </Menu.Item>
        {signOut ? (
          <>
            <DropdownMenuSeparator />
            <Menu.Item onClick={() => signOut()}>
              <Icon className="text-icon" glyph={signOutGlyph} size={14} />
              Sign out
            </Menu.Item>
          </>
        ) : null}
      </Menu.Popup>
    </Menu>
  );
}
