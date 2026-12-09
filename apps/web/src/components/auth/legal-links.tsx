import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { MUTED_LINK } from "@/lib/links/link-classes";

const LINK = cn(MUTED_LINK, "text-label");

export function LegalLinks({
  children,
  className,
  reloadDocument,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly reloadDocument?: boolean;
}) {
  return (
    <nav className={cn("flex items-center gap-5", className)}>
      {children}
      <Link className={LINK} reloadDocument={reloadDocument} to="/privacy">
        Privacy
      </Link>
      <Link className={LINK} reloadDocument={reloadDocument} to="/terms">
        Terms
      </Link>
    </nav>
  );
}
