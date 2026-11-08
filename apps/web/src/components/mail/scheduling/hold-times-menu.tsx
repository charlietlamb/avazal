import type { HoldExpiry } from "@avazal/schema/calendar/holds";
import { Button } from "@avazal/ui/components/buttons/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { CalendarCheckIcon } from "@phosphor-icons/react";
import { HOLD_EXPIRIES } from "@/mail/drafts/draft-holds";

export function HoldTimesMenu({
  disabled,
  onPick,
}: {
  readonly disabled: boolean;
  readonly onPick: (expiry: HoldExpiry) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button size="mail" type="button" variant="line">
            <CalendarCheckIcon />
            Hold these times
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuGroup>
          <p className={MENU_NOTE}>Keep them on your calendar</p>
          {HOLD_EXPIRIES.map(({ expiry, label }) => (
            <DropdownMenuItem key={expiry} onClick={() => onPick(expiry)}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
