import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import { installerUrl } from "@/lib/desktop/desktop-download";
import { FADE_LINK } from "@/lib/links/link-classes";

export function DesktopDownload() {
  return (
    <LandingFrame
      body="The agentic workspace for engineering teams, native on macOS."
      title="Avazal for Mac."
    >
      <div className="flex flex-col items-start gap-4.5">
        <a
          className={buttonVariants({ size: "xl" })}
          download
          href={installerUrl("arm64")}
        >
          <AppleIcon />
          Download for Apple silicon
        </a>
        <p className="text-label text-muted-foreground">
          On an Intel Mac?{" "}
          <a
            className={cn(FADE_LINK, "text-ink-secondary")}
            download
            href={installerUrl("x64")}
          >
            Download for Intel
          </a>
        </p>
      </div>
    </LandingFrame>
  );
}
