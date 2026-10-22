import { Dither } from "@avazal/ui/components/ui/dither";
import { LANDING_DITHER } from "@avazal/ui/lib/dither-presets";
import { cn } from "@avazal/ui/lib/utils";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/use-test-org-button";
import { LandingNav } from "@/components/landing/landing-nav";
import { BRAND_CTA } from "@/lib/link-classes";
import { useSignInResult } from "@/lib/use-sign-in-result";

const DEMO =
  "aspect-[16/10] w-full max-w-280 shrink-0 overflow-hidden rounded-panel bg-sidebar shadow-showcase";

export function Landing() {
  useSignInResult();
  return (
    <main className="relative isolate flex h-svh flex-col items-center overflow-hidden bg-background px-6 text-foreground">
      <Dither className="h-full" preset={LANDING_DITHER} />
      <LandingNav />
      <section className="flex w-full max-w-280 flex-col items-start gap-5 pt-32 lg:pt-41">
        <h1 className="font-light text-display leading-13 tracking-display lg:text-display-lg lg:leading-16">
          Agentic email
        </h1>
        <p className="max-w-140 font-light text-lead text-muted-foreground leading-6.5">
          Connect Gmail and Avazal sorts what comes in, drafts replies in your
          own voice and follows up on threads. Nothing sends until you approve
          it.
        </p>
        <div className="pt-1.5">
          <GoogleSignInButton className={cn(BRAND_CTA, "h-10 px-4")} />
        </div>
        {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      </section>
      <div className={cn(DEMO, "mt-12 lg:mt-14")}>
        <img
          alt="The Avazal inbox with a drafted reply ready to send"
          className="size-full object-cover object-top-left dark:hidden"
          height={1800}
          src="/landing/inbox-light.webp"
          width={2880}
        />
        <img
          alt="The Avazal inbox with a drafted reply ready to send"
          className="hidden size-full object-cover object-top-left dark:block"
          height={1800}
          src="/landing/inbox-dark.webp"
          width={2880}
        />
      </div>
    </main>
  );
}
