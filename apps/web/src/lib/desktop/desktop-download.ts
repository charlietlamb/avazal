const FEED = "https://downloads.avazal.com/mac";

type MacArch = "arm64" | "x64";

export const installerUrl = (arch: MacArch) => `${FEED}/Avazal-${arch}.dmg`;
