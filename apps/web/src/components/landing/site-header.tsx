import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { LandingMark } from "@/components/landing/landing-mark";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { FADE_LINK } from "@/lib/links/link-classes";

export function SiteHeader() {
  return (
    <header className="relative flex h-16 shrink-0 items-center justify-between border-border border-b px-6 sm:px-10">
      <LandingMark className="size-5.5" />
      <nav className="flex items-center gap-6">
        <Link
          className={cn(FADE_LINK, "text-label text-muted-foreground")}
          to="/download"
        >
          Download
        </Link>
        <button
          className={cn(buttonVariants({ variant: "glass" }), "text-label")}
          onClick={startGoogleSignIn}
          type="button"
        >
          Request access
        </button>
      </nav>
    </header>
  );
}
