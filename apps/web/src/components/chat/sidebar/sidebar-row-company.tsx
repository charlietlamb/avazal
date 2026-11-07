import type { ChatOrg } from "@avazal/schema/chat/chat";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactElement } from "react";
import { OrgIcon } from "@/components/chat/workspace/org-badge";

export function SidebarRowCompany({
  children,
  orgs,
}: {
  readonly children: ReactElement;
  readonly orgs: readonly ChatOrg[];
}) {
  const [org, ...others] = orgs;
  if (org === undefined) {
    return children;
  }
  const detail = others.length > 0 ? `+${others.length}` : org.domain;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent
        align="start"
        className="gap-1.5 px-2"
        side="bottom"
        sideOffset={2}
      >
        <OrgIcon className="size-3 rounded-xs text-badge leading-2" org={org} />
        {org.name}
        {detail === null ? null : (
          <span className="font-normal text-ink-faint">{detail}</span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
