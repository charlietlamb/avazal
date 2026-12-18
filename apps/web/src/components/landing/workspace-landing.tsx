import type { ReactNode } from "react";
import { LandingActions } from "@/components/landing/landing-actions";
import { LandingDownload } from "@/components/landing/landing-download";
import { LandingHero } from "@/components/landing/landing-hero";
import { LandingShell } from "@/components/landing/landing-shell";
import { WorkspaceDemo } from "@/components/landing/workspace-demo/workspace-demo";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";

import { HOME_TAGLINE, HOME_TITLE } from "@/lib/site/home-copy";

export function WorkspaceLanding({
  children,
}: {
  readonly children?: ReactNode;
}) {
  return (
    <LandingShell
      backdropClassName="h-[max(100svh,64rem)]"
      headerActions={<LandingDownload />}
    >
      <LandingHero
        className="gap-8 pt-12 sm:pt-16 max-sm:[&_h1]:text-jumbo"
        title={
          <>
            <span className="landing-rise block">{HOME_TITLE}</span>
            <span className="landing-rise block text-muted-foreground [--landing-step:1]">
              {HOME_TAGLINE}
            </span>
          </>
        }
      >
        <div className="landing-rise [--landing-rise:6px] [--landing-step:2]">
          <LandingActions />
        </div>
        {children}
        <WebsiteAnalytics />
      </LandingHero>
      <WorkspaceDemo />
    </LandingShell>
  );
}
