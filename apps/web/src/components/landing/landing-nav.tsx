import { Wordmark } from "@avazal/ui/components/wordmark";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { FADE_LINK } from "@/lib/link-classes";

export function LandingNav() {
  return (
    <header className="titlebar absolute inset-x-0 top-0 px-6">
      <div className="mx-auto flex h-17 max-w-280 items-center justify-between">
        <Link aria-label="Avazal home" className={FADE_LINK} to="/">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-5">
          <Link
            className={cn(FADE_LINK, "text-label text-muted-foreground")}
            to="/privacy"
          >
            Privacy
          </Link>
          <Link
            className={cn(FADE_LINK, "text-label text-muted-foreground")}
            to="/terms"
          >
            Terms
          </Link>
        </nav>
      </div>
    </header>
  );
}
