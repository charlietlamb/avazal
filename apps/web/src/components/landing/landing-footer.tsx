import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { FADE_LINK } from "@/lib/links/link-classes";

const FOOTER_LINK = cn(FADE_LINK, "text-muted-foreground");

export function LandingFooter() {
  return (
    <footer className="flex items-center justify-between py-8 text-label text-muted-foreground">
      <span>© {new Date().getFullYear()} Avazal</span>
      <nav className="flex items-center gap-5">
        <Link className={FOOTER_LINK} to="/privacy">
          Privacy
        </Link>
        <Link className={FOOTER_LINK} to="/terms">
          Terms
        </Link>
      </nav>
    </footer>
  );
}
