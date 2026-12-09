import { createElement } from "react";
import { InboxDemo } from "@/components/landing/inbox-demo/inbox-demo";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingShell } from "@/components/landing/landing-shell";
import webMcpScript from "@/components/landing/landing-webmcp.js?url&no-inline";
import { webMcpData } from "@/components/landing/landing-webmcp-data";
import { RequestAccessButton } from "@/components/landing/request-access-button";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";

export function Landing() {
  useSignInResult();
  return (
    <LandingShell backdropClassName="h-[max(100svh,64rem)]">
      <div className="flex flex-col">
        <LandingHero
          className="pt-16 sm:pt-20"
          title={
            <>
              <span className="landing-rise block">
                The inbox for agentic companies.
              </span>
              <span className="landing-rise block text-muted-foreground [--landing-step:1] lg:whitespace-nowrap">
                Everything your team needs from you.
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
          <WebsiteAnalytics replay />
        </LandingHero>
        <InboxDemo className="mt-14 h-128 sm:mt-16" />
      </div>
    </LandingShell>
  );
}
