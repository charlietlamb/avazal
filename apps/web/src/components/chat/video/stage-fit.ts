import type { ChatFile } from "@avazal/schema/chat-message";
import type { CSSProperties } from "react";

export const WIDE = 16 / 9;

export const ratioFit = (ratio: number): CSSProperties => ({
  aspectRatio: String(ratio),
  width: `min(100cqw, calc(100cqh * ${ratio}))`,
});

export const stageFit = (file: ChatFile): CSSProperties =>
  ratioFit(
    file.imageSize === null || file.imageSize.height === 0
      ? WIDE
      : file.imageSize.width / file.imageSize.height
  );
