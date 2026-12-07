import { Badge } from "@avazal/ui/components/badge/badge";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { showsSampleData } from "@/ledger/api/ledger";

export function PanelTitle({
  className,
  children,
  ...props
}: ComponentProps<"h1">) {
  return (
    <>
      <h1
        className={cn(
          "min-w-0 truncate font-medium text-ink text-sm/5",
          className
        )}
        title={typeof children === "string" ? children : undefined}
        {...props}
      >
        {children}
      </h1>
      {showsSampleData ? (
        <Badge className="skeleton-static max-md:hidden" variant="status">
          Sample data
        </Badge>
      ) : null}
    </>
  );
}
