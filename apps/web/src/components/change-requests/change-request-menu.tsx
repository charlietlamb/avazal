import { Button } from "@avazal/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { changeRequestAccessQuery } from "@/change-requests/change-requests-queries";
import { useStartChangeRequest } from "@/change-requests/use-start-change-request";
import { ChangeRequestForm } from "@/components/change-requests/change-request-form";
import { ChangeRequestRecent } from "@/components/change-requests/change-request-recent";

export function ChangeRequestMenu() {
  const available = useQuery(changeRequestAccessQuery).data?.available === true;
  const [open, setOpen] = useState(false);
  const start = useStartChangeRequest();
  useShortcut("j", {
    meta: true,
    disabled: !available,
    onTrigger: () => setOpen((current) => !current),
  });
  if (!available) {
    return null;
  }
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        render={
          <Button
            aria-label="Request a change"
            aria-pressed={open}
            data-design="change-request"
            size="icon-sm"
            title="Request a change"
            variant="titlebar"
          />
        }
      >
        <GitPullRequestIcon className="size-4" />
      </PopoverTrigger>
      <PopoverContent className="w-110 p-0">
        <ChangeRequestForm start={start} />
        <ChangeRequestRecent currentId={start.data?.id ?? null} />
      </PopoverContent>
    </Popover>
  );
}
