import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { FADE_LINK } from "@/lib/links/link-classes";

const LINK = cn(
  FADE_LINK,
  "text-label text-muted-foreground data-[status=active]:text-foreground"
);

export function LegalLinks({ className }: { readonly className?: string }) {
  return (
    <nav className={cn("flex items-center gap-5", className)}>
      <Link className={LINK} to="/privacy">
        Privacy
      </Link>
      <Link className={LINK} to="/terms">
        Terms
      </Link>
    </nav>
  );
}
