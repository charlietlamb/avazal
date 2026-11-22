import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { AppleLogoIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingMark } from "@/components/landing/landing-mark";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";

export function Landing() {
  useSignInResult();
  return (
    <main className="relative isolate flex h-svh flex-col overflow-hidden bg-panel text-foreground">
      <NewTabBackdrop background={null} />
      <div className="relative flex flex-1 flex-col px-6 sm:px-10 lg:px-28">
        <section className="flex max-w-180 flex-1 flex-col items-start justify-center gap-11">
          <LandingMark />
          <h1 className="font-display font-medium text-display-sm text-ink tracking-display-sm sm:text-display">
            The agentic workspace for engineering teams.
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className={buttonVariants({ size: "xl" })}
              onClick={startGoogleSignIn}
              type="button"
            >
              Request access
            </button>
            <Link
              className={buttonVariants({ variant: "outline", size: "xl" })}
              to="/download"
            >
              <AppleLogoIcon weight="fill" />
              Download for macOS
            </Link>
          </div>
          {import.meta.env.DEV ? <UseTestOrgButton /> : null}
        </section>
        <LandingFooter />
      </div>
    </main>
  );
}
