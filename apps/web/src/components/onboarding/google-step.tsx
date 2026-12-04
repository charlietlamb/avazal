import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { Button } from "@avazal/ui/components/buttons/button";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { GoogleMark } from "@/components/brand/google-mark";
import { GoogleReviewNote } from "@/components/onboarding/google-review-note";
import { OnboardingFrame } from "@/components/onboarding/onboarding-frame";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { startGmailConnectTo } from "@/errors/show-error-toast";

export function GoogleStep() {
  return (
    <OnboardingFrame>
      <OnboardingHeader
        body="Bring Gmail and Calendar into Avazal."
        mark={<GoogleMark className="size-7" tone="brand" />}
        title="Connect your Google account"
      />
      <div className="flex w-full flex-col gap-3">
        <div className="flex items-center gap-2">
          <Button
            className="h-9 flex-1"
            onClick={() => startGmailConnectTo(WORKSPACE_PATHS.welcome)}
            size="mail"
            variant="brand"
          >
            Continue with Google
          </Button>
          <Link
            className={cn(
              buttonVariants({ variant: "quiet", size: "mail" }),
              "h-9 px-3.5"
            )}
            to={WORKSPACE_PATHS.welcome}
          >
            Not now
          </Link>
        </div>
        <GoogleReviewNote />
      </div>
    </OnboardingFrame>
  );
}
