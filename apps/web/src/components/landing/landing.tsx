import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { createElement } from "react";
import { UseTestOrgButton } from "@/components/auth/test-org-button";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import webMcpScript from "@/components/landing/landing-webmcp.js?url&no-inline";
import { webMcpData } from "@/components/landing/landing-webmcp-data";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";
import { useMacInstallerUrl } from "@/lib/desktop/use-mac-installer-url";
import { PRODUCT_DESCRIPTION, PRODUCT_TITLE } from "@/lib/site/public-site";

export function Landing() {
  useSignInResult();
  const installerUrl = useMacInstallerUrl();
  return (
    <LandingFrame body={PRODUCT_DESCRIPTION} title={PRODUCT_TITLE}>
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
      {createElement("avazal-webmcp", {
        hidden: true,
        "data-tools": webMcpData,
      })}
      <script async src={webMcpScript} type="module" />
      {import.meta.env.DEV ? <UseTestOrgButton /> : null}
      <WebsiteAnalytics replay />
    </LandingFrame>
  );
}
