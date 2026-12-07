import { Badge } from "@avazal/ui/components/badge/badge";
import type { ReactNode } from "react";

export const APPROVAL_WAIT = "Waiting on an organization owner";

export function WaitingPill({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <Badge className={className} variant="status">
      <Badge.Dot tone="warning" />
      {children}
    </Badge>
  );
}
