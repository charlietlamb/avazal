import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { LandingMark } from "@/components/landing/landing-mark";
import { RequestAccessButton } from "@/components/landing/request-access-button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { startGoogleSignIn } from "@/errors/show-error-toast";

export function SiteHeader() {
  return (
    <header className="relative mx-auto flex h-14 w-full max-w-360 shrink-0 items-center justify-between px-6 sm:px-10">
      <LandingMark className="size-6" />
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <button
          className={cn(
            buttonVariants({ variant: "bare", size: "sm" }),
            "px-2.5 text-foreground/80 text-label hover:text-foreground"
          )}
          onClick={startGoogleSignIn}
          type="button"
        >
          Sign in
        </button>
        <RequestAccessButton size="sm" />
      </div>
    </header>
  );
}
