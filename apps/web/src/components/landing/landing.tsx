import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";
import { useMacInstallerUrl } from "@/lib/desktop/use-mac-installer-url";

export function Landing() {
  useSignInResult();
  const installerUrl = useMacInstallerUrl();
  return (
    <LandingFrame title="The agentic workspace for engineering teams.">
      <div className="flex flex-wrap items-center gap-3">
        <button
          className={buttonVariants({ size: "xl" })}
          onClick={startGoogleSignIn}
          type="button"
        >
          Request access
        </button>
        <a
          className={buttonVariants({ variant: "glass", size: "xl" })}
          download
          href={installerUrl}
        >
          <AppleIcon />
          Download for macOS
        </a>
      </div>
      {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      <WebsiteAnalytics replay />
    </LandingFrame>
  );
}
