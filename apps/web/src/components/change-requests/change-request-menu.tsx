import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { changeRequestAccessQuery } from "@/change-requests/change-requests-queries";
import { useChangeRequestForm } from "@/change-requests/use-change-request-form";
import { useStartChangeRequest } from "@/change-requests/use-start-change-request";
import { ChangeRequestForm } from "@/components/change-requests/change-request-form";
import { ChangeRequestRecent } from "@/components/change-requests/change-request-recent";
import { ChangeRequestSent } from "@/components/change-requests/change-request-sent";
import { useShortcutCommand } from "@/keyboard/use-command-keys";

export function ChangeRequestMenu() {
  const available = useQuery(changeRequestAccessQuery).data?.available === true;
  const [open, setOpen] = useState(false);
  const start = useStartChangeRequest();
  const form = useChangeRequestForm(start);
  const changeOpen = (next: boolean) => {
    if (next && start.isSuccess) {
      start.reset();
    }
    setOpen(next);
  };
  useShortcutCommand("changeRequest.toggle", () => changeOpen(!open), {
    disabled: !available,
  });
  if (!available) {
    return null;
  }
  return (
    <Popover onOpenChange={changeOpen} open={open}>
      <PopoverTrigger
        render={
          <IconButton
            aria-label="Request a change"
            aria-pressed={open}
            data-design="change-request"
            look="titlebar"
            title="Request a change"
          />
        }
      >
        <GitPullRequestIcon className="size-4" />
      </PopoverTrigger>
      <PopoverContent className="w-110 p-0">
        {start.isSuccess ? (
          <ChangeRequestSent
            onNew={start.reset}
            prompt={start.variables}
            sessionUrl={start.data.sessionUrl}
          />
        ) : (
          <ChangeRequestForm form={form} start={start} />
        )}
        <ChangeRequestRecent />
      </PopoverContent>
    </Popover>
  );
}
