import { Badge } from "@avazal/ui/components/badge/badge";
import type { StatusTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import type { ReactNode } from "react";

export const APPROVAL_WAIT = "Waiting on an organization owner";

export function WaitingPill({
  className,
  tone = "warning",
  children,
}: {
  readonly className?: string;
  readonly tone?: StatusTone;
  readonly children: ReactNode;
}) {
  return (
    <Badge className={className} variant="status">
      <Badge.Dot tone={tone} />
      {children}
    </Badge>
  );
}
