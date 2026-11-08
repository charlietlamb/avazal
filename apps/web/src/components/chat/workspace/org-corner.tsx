import type { ChatOrg } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import { OrgIcon } from "@/components/chat/workspace/org-badge";

const CORNER = {
  message: "size-2.5 outline-[1.5px] outline-panel",
  row: "size-2 *:text-transparent",
} as const;

export function OrgCorner({
  org,
  size,
  title,
}: {
  readonly org: ChatOrg;
  readonly size: keyof typeof CORNER;
  readonly title?: string;
}) {
  return (
    <span className="absolute -right-0.75 -bottom-0.75 flex" title={title}>
      <OrgIcon
        className={cn("rounded-2xs text-badge leading-2", CORNER[size])}
        org={org}
      />
    </span>
  );
}
