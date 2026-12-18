import { Button } from "@avazal/ui/components/buttons/button";
import type { ReactNode } from "react";
import { LandingMark } from "@/components/landing/landing-mark";
import { RequestAccessButton } from "@/components/landing/request-access-button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { startGoogleSignIn } from "@/errors/show-error-toast";

export function SiteHeader({
  children = <RequestAccessButton />,
}: {
  readonly children?: ReactNode;
}) {
  return (
    <header className="relative mx-auto flex h-14 w-full max-w-360 shrink-0 items-center justify-between px-6 sm:px-10">
      <LandingMark className="size-6" />
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <Button
          className="px-2.5 text-foreground/80 text-label hover:text-foreground"
          onClick={startGoogleSignIn}
          size="sm"
          variant="bare"
        >
          Sign in
        </Button>
        {children}
      </div>
    </header>
  );
}
