export type MacArch = "arm64" | "x64";

const FEED = "https://downloads.avazal.com/mac";

export const ARCH_LABEL: Record<MacArch, string> = {
  arm64: "Apple silicon",
  x64: "Intel",
};

export const installerUrl = (arch: MacArch) => `${FEED}/Avazal-${arch}.dmg`;

interface UserAgentData {
  getHighEntropyValues(
    hints: readonly string[]
  ): Promise<{ readonly architecture?: string }>;
}

export const detectMacArch = async (scope: Navigator): Promise<MacArch> => {
  const data = (scope as Navigator & { userAgentData?: UserAgentData })
    .userAgentData;
  const values = await data
    ?.getHighEntropyValues(["architecture"])
    .catch(() => null);
  return values?.architecture === "x86" ? "x64" : "arm64";
};
