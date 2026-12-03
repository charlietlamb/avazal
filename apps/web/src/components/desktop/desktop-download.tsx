import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import { WebsiteAnalytics } from "@/lib/analytics/website-analytics";
import { installerUrl } from "@/lib/desktop/desktop-download";

import { DOWNLOAD_DESCRIPTION } from "@/lib/site/public-site";

export function DesktopDownload() {
  return (
    <LandingFrame body={DOWNLOAD_DESCRIPTION} title="Avazal for Mac.">
      <div className="flex flex-wrap items-center gap-3">
        <a
          className={buttonVariants({ size: "xl" })}
          download
          href={installerUrl("arm64")}
        >
          <AppleIcon />
          Download for Apple silicon
        </a>
        <a
          className={cn(
            buttonVariants({ variant: "glass", size: "xl" }),
            "text-muted-foreground"
          )}
          download
          href={installerUrl("x64")}
        >
          Download for Intel
        </a>
      </div>
      <WebsiteAnalytics replay />
    </LandingFrame>
  );
}
