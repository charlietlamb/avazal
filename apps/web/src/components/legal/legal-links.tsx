import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";

const LEGAL_LINK =
  "text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground";

export function LegalLinks({ className }: { readonly className?: string }) {
  return (
    <nav
      aria-label="Legal"
      className={cn("flex items-center gap-4", className)}
    >
      <Link className={LEGAL_LINK} to="/privacy">
        Privacy
      </Link>
      <Link className={LEGAL_LINK} to="/terms">
        Terms
      </Link>
    </nav>
  );
}
