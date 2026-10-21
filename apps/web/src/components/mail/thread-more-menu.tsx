import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { LabelMenuChoice } from "@/components/mail/label-menu-choice";
import { LabelMenuReset } from "@/components/mail/label-menu-reset";
import { MoreIcon } from "@/components/mail/nav-icons";
import { senderName } from "@/mail/addresses";

export function ThreadMoreMenu({
  detail,
  labels,
}: {
  readonly detail: ThreadDetail;
  readonly labels: readonly SmartLabel[];
}) {
  const { thread } = detail;
  const name = senderName(thread.from, thread.fromEmail);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={`More for mail from ${name}`}
            className="text-icon"
            size="mail-icon"
            variant="ghost"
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
