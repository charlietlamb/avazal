import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SettingsCard } from "@/components/settings/settings-card";
import {
  ARCH_LABEL,
  detectMacArch,
  installerUrl,
  type MacArch,
  releaseQuery,
} from "@/lib/desktop-download";
import { FADE_LINK } from "@/lib/link-classes";

const FIRST_OPEN = [
  "Drag Avazal to Applications and open it.",
  "When macOS says it can't be opened, go to System Settings → Privacy & Security.",
  "Click Open Anyway. You only do this once.",
];

const other = (arch: MacArch): MacArch => (arch === "arm64" ? "x64" : "arm64");

export function DesktopDownload() {
  const [arch, setArch] = useState<MacArch>("arm64");
  const release = useQuery(releaseQuery);
  useEffect(() => {
    detectMacArch(navigator).then(setArch);
  }, []);
  const version = release.data?.version ?? null;
  return (
    <AuthFrame
      body={
        version === null
          ? "Updates itself when a new version is out."
          : `Version ${version} · Updates itself`
      }
      title="Avazal for Mac"
    >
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
      <div className="w-90 max-w-full">
        <SettingsCard density="relaxed" title="Opening it the first time">
          {FIRST_OPEN.map((step, index) => (
            <li
              className="flex gap-2 px-4 text-ink-muted text-label leading-5"
              key={step}
            >
              <span className="w-3 shrink-0 tabular-nums">{index + 1}.</span>
              {step}
            </li>
          ))}
        </SettingsCard>
      </div>
    </AuthFrame>
  );
}
