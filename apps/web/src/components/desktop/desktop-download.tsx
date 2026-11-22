import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import { installerUrl } from "@/lib/desktop/desktop-download";

export function DesktopDownload() {
  return (
    <LandingFrame title="Avazal for Mac.">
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
          className={buttonVariants({ variant: "glass", size: "xl" })}
          download
          href={installerUrl("x64")}
        >
          Download for Intel
        </a>
      </div>
    </LandingFrame>
  );
}
