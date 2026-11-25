const FEED = "https://downloads.avazal.com/mac";

type MacArch = "arm64" | "x64";

interface ArchHints {
  getHighEntropyValues?: (
    hints: ["architecture"]
  ) => Promise<{ architecture?: string }>;
}

export const DEFAULT_MAC_ARCH: MacArch = "arm64";

export const installerUrl = (arch: MacArch) => `${FEED}/Avazal-${arch}.dmg`;

export const detectMacArch = async (): Promise<MacArch> => {
  const hints = (navigator as { userAgentData?: ArchHints }).userAgentData;
  const values = await hints
    ?.getHighEntropyValues?.(["architecture"])
    .catch(() => undefined);
  return values?.architecture === "x86" ? "x64" : DEFAULT_MAC_ARCH;
};
