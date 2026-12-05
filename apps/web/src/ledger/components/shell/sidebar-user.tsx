import { useSuspenseQuery } from "@tanstack/react-query";
import { Menu } from "@/ledger/components/menu/menu";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { ProfileMenu } from "@/ledger/components/shell/profile-menu";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function SidebarUser() {
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <Menu>
      <Menu.Trigger
        aria-label={`Profile menu for ${session.person.name}`}
        className="mt-0.5 flex h-10 w-full shrink-0 cursor-default items-center gap-2.5 rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4 data-popup-open:bg-alpha-4"
      >
        <PersonAvatar person={session.person} />
        <span className="truncate font-medium text-ink-body text-label/4.5">
          {session.person.name}
        </span>
      </Menu.Trigger>
      <ProfileMenu session={session} />
    </Menu>
  );
}
