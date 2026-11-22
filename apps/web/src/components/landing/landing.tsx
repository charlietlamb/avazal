import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";

export function Landing() {
  useSignInResult();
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
        <Link
          className={buttonVariants({ variant: "glass", size: "xl" })}
          to="/download"
        >
          <AppleIcon />
          Download for macOS
        </Link>
      </div>
      {import.meta.env.DEV ? <UseTestOrgButton /> : null}
    </LandingFrame>
  );
}
