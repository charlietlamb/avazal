import { Dither } from "@avazal/ui/components/ui/dither/dither";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { LANDING_DITHER } from "@avazal/ui/lib/theme/dither-presets";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingMark } from "@/components/landing/landing-mark";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";

export function Landing() {
  useSignInResult();
  return (
    <main className="relative isolate flex h-svh flex-col overflow-hidden bg-background px-6 text-foreground sm:px-10 sm:pt-21">
      <Dither className="h-full" preset={LANDING_DITHER} />
      <section className="flex max-w-170 flex-1 flex-col items-start justify-center gap-5.5">
        <div className="pb-1.5">
          <LandingMark />
        </div>
        <h1 className="font-display font-semibold text-ink text-subject tracking-control">
          Avazal is the operating system for engineering teams. It reads
          everything your team reads, so you don't have to.
        </h1>
        <p className="font-display text-ink-body text-subject tracking-control">
          There's nothing new to learn. It sits across your mail, Slack and
          calendar, and drafts the next step for the right person.
        </p>
        <div className="flex flex-wrap items-center gap-2.5 pt-4">
          <GoogleSignInButton
            className={buttonVariants({ variant: "brand", size: "lg" })}
            label="Sign up for waitlist"
          />
          <Link
            className={buttonVariants({ variant: "outline", size: "lg" })}
            to="/download"
          >
            <DownloadSimpleIcon weight="bold" />
            Download
          </Link>
        </div>
        {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      </section>
      <LandingFooter />
    </main>
  );
}
