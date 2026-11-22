const FEED = "https://downloads.avazal.com/mac";

export const installerUrl = (arch: "arm64" | "x64") =>
  `${FEED}/Avazal-${arch}.dmg`;
