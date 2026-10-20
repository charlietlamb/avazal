import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail-ai";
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
import { LabelChips } from "@/components/mail/label-chips";
import { LabelMenuChoice } from "@/components/mail/label-menu-choice";
import { LabelMenuReset } from "@/components/mail/label-menu-reset";
import { senderName } from "@/mail/addresses";
import { appliedLabels } from "@/mail/thread-labels";

export function LabelChipMenu({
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
        aria-label={`Labels for mail from ${name}`}
        className="group/labels flex cursor-pointer items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <LabelChips labels={appliedLabels(thread.labels, labels)} />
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
