import { Button } from "@avazal/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { MagicWandIcon } from "@phosphor-icons/react";
import type { CalendarWindow } from "@/calendar/calendar-layout";
import { FindTimesForm } from "@/calendar/find-times-form";

export function FindTimesPopover({
  window,
}: {
  readonly window: CalendarWindow;
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button size="mail" variant="line">
            <MagicWandIcon weight="fill" />
            Find free times
          </Button>
        }
      />
      <PopoverContent>
        <FindTimesForm window={window} />
      </PopoverContent>
    </Popover>
  );
}
