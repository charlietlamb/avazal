import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { FLOATING_MENU } from "@/components/mail/floating-menu";
import { ChevronIcon } from "@/components/mail/nav-icons";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";

export function AccountTitleMenu({
  user,
}: {
  readonly user: SidebarUserInfo | null;
}) {
  if (user === null) {
    return <span aria-hidden className="h-7" />;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex h-7 min-w-0 items-center gap-1.5 rounded-control px-2 outline-none hover:bg-chip focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-chip"
        data-design="account-title"
      >
        <span className="truncate font-semibold text-ink text-label leading-4">
          {user.email}
        </span>
        <ChevronIcon className="size-3 shrink-0 text-ink-faint" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={cn("w-60", FLOATING_MENU)}>
        <AccountMenuItems user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
