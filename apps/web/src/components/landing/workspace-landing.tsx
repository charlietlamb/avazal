import { LandingHero } from "@/components/landing/landing-hero";
import { LandingShell } from "@/components/landing/landing-shell";
import { RequestAccessButton } from "@/components/landing/request-access-button";
import { WorkspaceDemo } from "@/components/landing/workspace-demo/workspace-demo";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";

export function WorkspaceLanding() {
  return (
    <LandingShell backdropClassName="h-[max(100svh,64rem)]">
      <LandingHero
        className="pt-16 sm:pt-20"
        title={
          <>
            <span className="landing-rise block">
              The workspace for agentic teams.
            </span>
            <span className="landing-rise block text-muted-foreground [--landing-step:1]">
              Your people, tools, and agents.
            </span>
          </>
        }
      >
        <div className="landing-rise [--landing-rise:6px] [--landing-step:2]">
          <RequestAccessButton size="xl" />
        </div>
        <WebsiteAnalytics />
      </LandingHero>
      <WorkspaceDemo />
    </LandingShell>
  );
}
