import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useQuery } from "@tanstack/react-query";
import { AppleIcon } from "@/components/icons/app-icons";
import { LandingFrame } from "@/components/landing/landing-frame";
import {
  ARCH_LABEL,
  detectMacArch,
  installerUrl,
  type MacArch,
} from "@/lib/desktop/desktop-download";

const other = (arch: MacArch): MacArch => (arch === "arm64" ? "x64" : "arm64");

export function DesktopDownload() {
  const { data: arch = "arm64" } = useQuery({
    queryKey: ["mac-arch"],
    queryFn: () => detectMacArch(navigator),
    staleTime: Number.POSITIVE_INFINITY,
  });
  return (
    <LandingFrame title="Avazal for Mac.">
      <div className="flex flex-wrap items-center gap-3">
        <a
          className={buttonVariants({ size: "xl" })}
          download
          href={installerUrl(arch)}
        >
          <AppleIcon />
          Download for {ARCH_LABEL[arch]}
        </a>
        <a
          className={buttonVariants({ variant: "glass", size: "xl" })}
          download
          href={installerUrl(other(arch))}
        >
          Download for {ARCH_LABEL[other(arch)]}
        </a>
      </div>
    </LandingFrame>
  );
}
