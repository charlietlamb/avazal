import { Badge } from "@avazal/ui/components/badge/badge";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { showsSampleData } from "@/ledger/api/ledger";

export function PanelTitle({ className, ...props }: ComponentProps<"h1">) {
  return (
    <>
      <h1
        className={cn("font-medium text-ink text-sm/5", className)}
        {...props}
      />
      {showsSampleData ? <Badge variant="status">Sample data</Badge> : null}
    </>
  );
}
