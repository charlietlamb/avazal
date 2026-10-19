import { Dither } from "@avazal/ui/components/ui/dither";
import { LANDING_DITHER } from "@avazal/ui/lib/dither-presets";
import { cn } from "@avazal/ui/lib/utils";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { UseTestOrgButton } from "@/components/auth/use-test-org-button";
import { LandingNav } from "@/components/landing/landing-nav";
import { LegalLinks } from "@/components/legal/legal-links";
import { BRAND_CTA, SECONDARY_CTA } from "@/lib/link-classes";
import { CONTACT_URL } from "@/lib/urls";

const DEMO =
  "aspect-[16/10] w-full max-w-[1120px] overflow-hidden rounded-[12px] bg-sidebar shadow-[0_0_0_1px_rgb(15_23_42/10%),0_2px_4px_rgb(15_23_42/4%),0_40px_100px_rgb(18_0_255/18%)] dark:shadow-[0_0_0_1px_rgb(255_255_255/8%),0_2px_4px_rgb(0_0_0/30%),0_40px_100px_rgb(0_0_0/50%)]";

export function Landing() {
  return (
    <main className="relative isolate flex min-h-svh flex-col items-center overflow-hidden bg-background px-6 text-foreground">
      <Dither className="h-full" preset={LANDING_DITHER} />
      <LandingNav />
      <section className="flex w-full max-w-[1120px] flex-col items-start gap-5 pt-32 lg:pt-[180px]">
        <h1 className="max-w-[820px] text-pretty font-light text-[40px] leading-[44px] tracking-[-0.04em] lg:text-[64px] lg:leading-[66px] lg:tracking-[-0.045em]">
          Agentic email that works your inbox for you.
        </h1>
        <p className="max-w-[560px] font-light text-[17px] text-muted-foreground leading-[26px]">
          Connect Gmail and Avazal sorts what comes in, drafts replies in your
          own voice and follows up on threads. Nothing sends until you approve
          it.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1.5">
          <a className={cn(BRAND_CTA, "h-10 px-[18px]")} href={CONTACT_URL}>
            Talk to us
          </a>
          <GoogleSignInButton
            className={cn(
              SECONDARY_CTA,
              "h-10 bg-background/80 px-[18px] backdrop-blur-sm"
            )}
          />
        </div>
        {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      </section>
      <div className={cn(DEMO, "mt-14 lg:mt-[72px]")}>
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
      <LegalLinks className="w-full max-w-[1120px] py-10" />
    </main>
  );
}
