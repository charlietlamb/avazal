import { DOCS_URL } from "@avazal/schema/public/docs";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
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
import { FADE_LINK } from "@/lib/links/link-classes";
import {
  MCP_GUIDE_URL,
  PRODUCT_DESCRIPTION,
  PRODUCT_TITLE,
} from "@/lib/site/public-site";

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
      <p className="max-w-140 text-pretty text-body text-muted-foreground">
        Find decisions across Slack and email, turn conversations into tasks,
        and keep the documents and calendar events behind the work in view.
        Connect your own agent with MCP or build an integration with the API.
        Workspace members choose what their connected clients can read or
        change.
      </p>
      <nav
        aria-label="Learn more"
        className="flex flex-wrap gap-x-5 gap-y-2 text-label"
      >
        <a className={FADE_LINK} href={`${DOCS_URL}/api-reference/overview`}>
          Avazal API docs
        </a>
        <a className={FADE_LINK} href={MCP_GUIDE_URL}>
          Avazal MCP server
        </a>
        <Link className={FADE_LINK} to="/developers">
          Developer docs
        </Link>
        <Link className={FADE_LINK} to="/pricing">
          Pricing
        </Link>
      </nav>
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
