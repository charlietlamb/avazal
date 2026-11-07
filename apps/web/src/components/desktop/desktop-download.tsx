import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { AuthFrame } from "@/components/auth/auth-frame";
import {
  ARCH_LABEL,
  detectMacArch,
  installerUrl,
  type MacArch,
} from "@/lib/desktop/desktop-download";
import { FADE_LINK } from "@/lib/links/link-classes";

const other = (arch: MacArch): MacArch => (arch === "arm64" ? "x64" : "arm64");

export function DesktopDownload() {
  const { data: arch = "arm64" } = useQuery({
    queryKey: ["mac-arch"],
    queryFn: () => detectMacArch(navigator),
    staleTime: Number.POSITIVE_INFINITY,
  });
  return (
    <AuthFrame title="Avazal for Mac">
      <div className="flex flex-col items-center gap-2.5">
        <a
          className={buttonVariants({ variant: "brand", size: "lg" })}
          download
          href={installerUrl(arch)}
        >
          <DownloadSimpleIcon weight="bold" />
          Download for {ARCH_LABEL[arch]}
        </a>
        <p className="text-ink-faint text-xs leading-4">
          {ARCH_LABEL[other(arch)]} Mac?{" "}
          <a
            className={cn(FADE_LINK, "text-ink-muted underline")}
            download
            href={installerUrl(other(arch))}
          >
            Download for {ARCH_LABEL[other(arch)]}
          </a>
        </p>
      </div>
    </AuthFrame>
  );
}
