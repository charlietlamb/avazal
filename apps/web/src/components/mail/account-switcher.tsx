import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  CheckIcon,
  PlusIcon,
  SignOutIcon,
  UserSwitchIcon,
} from "@phosphor-icons/react";
import type { KeyboardEvent } from "react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import {
  startAddAccount,
  startSignOutAll,
  startSwitchAccount,
} from "@/errors/show-error-toast";
import type { DeviceAccount } from "@/lib/device-accounts";

const MAX_NUMBERED_ACCOUNTS = 9;

const switchTo = (account: DeviceAccount) => {
  if (!account.active) {
    startSwitchAccount(account.token);
  }
};

export function AccountSwitcher({
  accounts,
}: {
  readonly accounts: readonly DeviceAccount[];
}) {
  const switchByNumber = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = Number.parseInt(event.key, 10) - 1;
    const account = accounts[index];
    if (index >= MAX_NUMBERED_ACCOUNTS || !account) {
      return;
    }
    event.preventDefault();
    switchTo(account);
  };
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <UserSwitchIcon />
        Switch account
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-68" onKeyDown={switchByNumber}>
        <DropdownMenuGroup>
          <p className={MENU_NOTE}>Signed in on this device</p>
          {accounts.map((account, index) => (
            <DropdownMenuItem
              key={account.token}
              onClick={() => switchTo(account)}
            >
              <ContactAvatar
                email={account.email}
                image={account.image}
                name={account.name}
                owner={account.active}
              />
              <span className="min-w-0 flex-1 truncate">{account.email}</span>
              <CheckIcon
                aria-label={account.active ? "Signed in" : undefined}
                className={cn("size-3.5", !account.active && "invisible")}
              />
              <span
                aria-hidden="true"
                className={cn(
                  "w-3 text-right text-ink-faint text-xs tabular-nums leading-4",
                  index >= MAX_NUMBERED_ACCOUNTS && "invisible"
                )}
              >
                {index + 1}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={startAddAccount}>
          <PlusIcon className="size-5 p-0.5" />
          Add account
        </DropdownMenuItem>
        {accounts.length > 1 ? (
          <DropdownMenuItem onClick={startSignOutAll}>
            <SignOutIcon className="size-5 p-0.5" />
            Sign out of all accounts
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
