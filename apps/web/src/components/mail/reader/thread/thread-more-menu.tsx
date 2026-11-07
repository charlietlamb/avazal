import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail/ai";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { MoreIcon } from "@/components/icons/app-icons";
import { LabelMenuChoice } from "@/components/mail/labels/label-menu-choice";
import { LabelMenuReset } from "@/components/mail/labels/label-menu-reset";
import { threadSender } from "@/mail/threads/thread-row-text";

export function ThreadMoreMenu({
  detail,
  labels,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
}) {
  const { thread } = detail;
  const name = threadSender(thread);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton
            aria-label={`More for mail from ${name}`}
            className="text-icon"
            look="mail"
          />
        }
      >
        <MoreIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {labels.length > 0 ? (
          <DropdownMenuGroup>
            <p className={cn("truncate", MENU_NOTE)}>
              Always label mail from {name}
            </p>
            {labels.map((label) => (
              <LabelMenuChoice detail={detail} key={label.id} label={label} />
            ))}
          </DropdownMenuGroup>
        ) : (
          <p className={cn("truncate", MENU_NOTE)}>
            Labels sort mail by what it's about.
          </p>
        )}
        <LabelMenuReset detail={detail} labels={labels} />
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link to="/settings/labels" />}>
          <span className="size-4" />
          {labels.length > 0 ? "Edit labels" : "Create a label"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
