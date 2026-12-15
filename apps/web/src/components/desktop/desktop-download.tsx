import { DesktopActionLink } from "@/components/desktop/desktop-action-link";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { installerUrl } from "@/lib/desktop/desktop-download";

import { DOWNLOAD_DESCRIPTION } from "@/lib/site/public-site";

export function DesktopDownload() {
  return (
    <LandingFrame body={DOWNLOAD_DESCRIPTION} title="Avazal for Mac.">
      <div className="flex flex-wrap items-center gap-3">
        <DesktopActionLink download href={installerUrl("arm64")}>
          <AppleIcon />
          Download for Apple silicon
        </DesktopActionLink>
        <DesktopActionLink
          className="text-muted-foreground"
          download
          href={installerUrl("x64")}
          variant="glass"
        >
          Download for Intel
        </DesktopActionLink>
      </div>
      <WebsiteAnalytics />
    </LandingFrame>
  );
}
