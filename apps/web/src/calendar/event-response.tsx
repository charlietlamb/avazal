import type { CalendarEventDetail } from "@avazal/schema/calendar-api";
import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RESPONSES, responseLabel } from "@/calendar/event-details";
import { respondMutation } from "@/calendar/respond-mutation";

export function EventResponse({
  detail,
}: {
  readonly detail: CalendarEventDetail;
}) {
  const queryClient = useQueryClient();
  const me = detail.attendees.find(({ self }) => self);
  const respond = useMutation(respondMutation(queryClient, detail.id));
  if (me === undefined || me.organizer) {
    return null;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button className="shrink-0" size="mail" variant="line" />}
      >
        {me.responseStatus === "accepted" ? (
          <CheckIcon className="size-3.5 text-success" weight="bold" />
        ) : null}
        {responseLabel(me.responseStatus)}
        <CaretDownIcon className="size-3 text-ink-subtle" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {RESPONSES.map(({ label, value }) => (
          <DropdownMenuItem key={value} onClick={() => respond.mutate(value)}>
            <span className="flex-1">{label}</span>
            {me.responseStatus === value ? (
              <CheckIcon className="size-3.5 text-ink" weight="bold" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
