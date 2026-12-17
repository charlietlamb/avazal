import { createElement } from "react";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingShell } from "@/components/landing/landing-shell";
import webMcpScript from "@/components/landing/landing-webmcp.js?url&no-inline";
import { webMcpData } from "@/components/landing/landing-webmcp-data";
import { RequestAccessButton } from "@/components/landing/request-access-button";
import { SlackDemo } from "@/components/landing/slack-demo/slack-demo";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";
import { HOME_TAGLINE, HOME_TITLE } from "@/lib/site/home-copy";

export function Landing() {
  useSignInResult();
  return (
    <LandingShell backdropClassName="h-[max(100svh,64rem)]">
      <div className="flex flex-col">
        <LandingHero
          className="pt-16 sm:pt-20 max-sm:[&_h1]:text-jumbo"
          title={
            <>
              <span className="landing-rise block">{HOME_TITLE}</span>
              <span className="landing-rise block text-balance text-muted-foreground [--landing-step:1]">
                {HOME_TAGLINE}
              </span>
            </>
          }
        >
          <div className="landing-rise [--landing-rise:6px] [--landing-step:2]">
            <RequestAccessButton size="xl" />
          </div>
          {createElement("avazal-webmcp", {
            hidden: true,
            "data-tools": webMcpData,
          })}
          <script async src={webMcpScript} type="module" />
          <WebsiteAnalytics />
        </LandingHero>
        <SlackDemo />
      </div>
    </LandingShell>
  );
}
