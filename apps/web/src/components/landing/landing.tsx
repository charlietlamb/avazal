import { Dither } from "@avazal/ui/components/ui/dither";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { LANDING_DITHER } from "@avazal/ui/lib/dither-presets";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/use-test-org-button";
import { LandingNav } from "@/components/landing/landing-nav";
import { REQUEST_ACCESS_URL } from "@/lib/request-access";
import { useSignInResult } from "@/lib/use-sign-in-result";

export function Landing() {
  useSignInResult();
  return (
    <main className="relative isolate flex h-svh flex-col items-center overflow-hidden bg-background px-6 text-foreground">
      <Dither className="h-full" preset={LANDING_DITHER} />
      <LandingNav />
      <section className="flex w-full max-w-280 flex-1 flex-col items-start justify-center gap-5.5 pb-16">
        <h1 className="font-display font-medium text-display-sm tracking-display-xl sm:text-display lg:text-display-xl">
          The operating system <br className="hidden sm:block" />
          for engineering teams
        </h1>
        <p className="max-w-130 text-base text-muted-foreground">
          One brain across your mail, Slack and calendar. It notices what's
          owed, tells the right person and drafts the next step.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
          <a
            className={buttonVariants({ variant: "brand", size: "lg" })}
            href={REQUEST_ACCESS_URL}
            rel="noopener"
            target="_blank"
          >
            Request access
          </a>
          <GoogleSignInButton
            className={buttonVariants({ variant: "outline", size: "lg" })}
          />
        </div>
        {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      </section>
    </main>
  );
}
