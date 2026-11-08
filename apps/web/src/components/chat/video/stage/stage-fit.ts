import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { CSSProperties } from "react";

const WIDE = 16 / 9;

export const stageFit = (file: ChatFile): CSSProperties => {
  const ratio =
    file.imageSize === null || file.imageSize.height === 0
      ? WIDE
      : file.imageSize.width / file.imageSize.height;
  return {
    aspectRatio: String(ratio),
    width: `min(100cqw, calc(100cqh * ${ratio}))`,
  };
};
