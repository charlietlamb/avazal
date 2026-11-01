import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";

export type MacArch = "arm64" | "x64";

const FEED = "https://downloads.avazal.com/mac";
const RELEASE_STALE_MS = 5 * 60_000;

const Release = Schema.Struct({ version: Schema.String });
const decodeRelease = Schema.decodeUnknownSync(Release);

export const ARCH_LABEL: Record<MacArch, string> = {
  arm64: "Apple silicon",
  x64: "Intel",
};

export const installerUrl = (arch: MacArch) => `${FEED}/Avazal-${arch}.dmg`;

export const releaseQuery = queryOptions({
  queryKey: ["desktop-release"],
  queryFn: async () => {
    const response = await fetch(`${FEED}/release.json`, {
      cache: "no-store",
    });
    return response.ok ? decodeRelease(await response.json()) : null;
  },
  staleTime: RELEASE_STALE_MS,
});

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
