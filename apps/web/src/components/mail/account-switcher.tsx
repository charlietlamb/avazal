import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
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
import { useMailUiDispatch, useMailUiSelect } from "@/mail/use-mail-ui";

const MAX_NUMBERED_ACCOUNTS = 9;

const switchTo = (account: DeviceAccount) => {
  if (!account.active) {
    startSwitchAccount(account.token);
  }
};

export function AccountSwitcher({
  accounts,
  currentEmail,
}: {
  readonly accounts: readonly DeviceAccount[];
  readonly currentEmail: string | null;
}) {
  const isCurrent = (account: DeviceAccount) =>
    account.active || account.email === currentEmail;
  const open = useMailUiSelect((state) => state.overlay === "accounts");
  const dispatch = useMailUiDispatch();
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
    <DropdownMenuSub
      onOpenChange={(next) =>
        dispatch({ type: "overlay", overlay: next ? "accounts" : "account" })
      }
      open={open}
    >
      <DropdownMenuSubTrigger>
        <UserSwitchIcon className={MENU_ICON} />
        <span className="flex-1">Switch account</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent
        alignOffset={-4}
        className="w-64"
        data-design="accounts-menu"
        onKeyDown={switchByNumber}
        sideOffset={9}
      >
        <DropdownMenuGroup>
          {accounts.map((account) => (
            <DropdownMenuItem
              className={cn(isCurrent(account) && "text-ink")}
              key={account.token}
              onClick={() => switchTo(account)}
            >
              <ContactAvatar
                className="rounded-xs"
                email={account.email}
                image={account.image}
                name={account.name}
                owner={isCurrent(account)}
                size="xs"
              />
              <span className="min-w-0 flex-1 truncate">{account.email}</span>
              {isCurrent(account) ? (
                <CheckIcon aria-label="Signed in" className={MENU_ICON} />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {accounts.length > 0 ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem className="text-ink-muted" onClick={startAddAccount}>
          <PlusIcon className={MENU_ICON} />
          Add account
        </DropdownMenuItem>
        {accounts.length > 1 ? (
          <DropdownMenuItem
            className="text-ink-muted"
            onClick={startSignOutAll}
          >
            <SignOutIcon className={MENU_ICON} />
            Sign out of all accounts
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
