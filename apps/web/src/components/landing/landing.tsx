import { Dither } from "@avazal/ui/components/ui/dither";
import { LANDING_DITHER } from "@avazal/ui/lib/dither-presets";
import { cn } from "@avazal/ui/lib/utils";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { LandingNav } from "@/components/landing/landing-nav";
import { ThemeShortcut } from "@/components/layout/theme-shortcut";
import { LegalLinks } from "@/components/legal/legal-links";
import { PRIMARY_CTA, SECONDARY_CTA } from "@/lib/link-classes";
import { CONTACT_URL } from "@/lib/urls";

export function Landing() {
  return (
    <main className="relative isolate min-h-svh overflow-hidden bg-background text-foreground">
      <Dither preset={LANDING_DITHER} />
      <LandingNav />
      <ThemeShortcut />
      <section className="absolute inset-x-6 bottom-16 flex flex-col gap-8 lg:inset-x-[72px] lg:bottom-[88px] lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <h1
          className={cn(
            "max-w-[760px] text-pretty font-light text-[40px] leading-[44px] tracking-[-0.04em] lg:text-[64px] lg:leading-[66px] lg:tracking-[-0.045em]"
          )}
        >
          Agentic email that works your inbox for you.
        </h1>
        <div className="flex w-full max-w-[380px] shrink-0 flex-col gap-5 lg:pb-1.5">
          <p className="max-w-[372px] font-light text-[16px] text-muted-foreground leading-6">
            Connect Gmail and Avazal sorts what comes in, drafts replies in your
            own voice and follows up on threads. Nothing sends until you approve
            it.
          </p>
          <div className="flex flex-wrap gap-2">
            <a className={cn(PRIMARY_CTA, "h-9 px-4")} href={CONTACT_URL}>
              Talk to us
            </a>
            <GoogleSignInButton className={cn(SECONDARY_CTA, "h-9 px-4")} />
          </div>
        </div>
      </section>
      <LegalLinks className="absolute bottom-6 left-6 lg:left-[72px]" />
    </main>
  );
}
