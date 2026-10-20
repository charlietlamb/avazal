import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon, PlusIcon, UserSwitchIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { startAddAccount, startSwitchAccount } from "@/errors/show-error-toast";
import type { DeviceAccount } from "@/lib/device-accounts";

export function AccountSwitcher({
  accounts,
}: {
  readonly accounts: readonly DeviceAccount[];
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <UserSwitchIcon />
        Accounts
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-64">
        <DropdownMenuGroup>
          {accounts.map((account) => (
            <DropdownMenuItem
              key={account.token}
              onClick={
                account.active
                  ? undefined
                  : () => startSwitchAccount(account.token)
              }
            >
              <ContactAvatar
                email={account.email}
                image={account.image}
                name={account.name}
                owner={account.active}
                size="md"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-ink">{account.name}</span>
                <span className="truncate text-ink-faint text-xs leading-4">
                  {account.email}
                </span>
              </span>
              <CheckIcon
                aria-label={account.active ? "Signed in" : undefined}
                className={cn("size-3.5", !account.active && "invisible")}
              />
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={startAddAccount}>
          <PlusIcon />
          Add account
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
