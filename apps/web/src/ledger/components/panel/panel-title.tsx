import { Badge } from "@avazal/ui/components/badge/badge";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { showsSampleData } from "@/ledger/api/ledger";

interface PanelTitleProps extends ComponentProps<"h1"> {
  readonly live?: boolean;
}

export function PanelTitle({
  className,
  live = false,
  ...props
}: PanelTitleProps) {
  return (
    <>
      <h1
        className={cn("font-medium text-ink text-sm/5", className)}
        {...props}
      />
      {showsSampleData || !live ? (
        <Badge variant="status">Sample data</Badge>
      ) : null}
    </>
  );
}
