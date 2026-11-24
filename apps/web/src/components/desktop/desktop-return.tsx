import { desktopOpenUrl } from "@avazal/schema/desktop/bridge";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useEffect } from "react";
import { openApp } from "@/components/desktop/handoff-client";
import { LandingFrame } from "@/components/landing/landing-frame";
import { useTrackSignUp } from "@/lib/analytics/use-track-sign-up";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { desktopScheme } from "@/lib/desktop/desktop-scheme";

export function DesktopReturn({
  next,
  error,
}: {
  readonly next?: string;
  readonly error?: string;
}) {
  const target = desktopOpenUrl(next ?? "/", desktopScheme);
  useTrackSignUp();
  useEffect(() => {
    if (!(error || next)) {
      openApp();
    }
  }, [error, next]);
  return (
    <LandingFrame
      body={
        error
          ? "Something went wrong. Return to Avazal and try again."
          : "You can close this tab once Avazal opens."
      }
      title={error ? "Sign-in did not finish." : "Opening Avazal."}
    >
      <a className={buttonVariants({ size: "xl" })} href={target}>
        Open Avazal
      </a>
      <WebsiteAnalytics replay={false} />
    </LandingFrame>
  );
}
